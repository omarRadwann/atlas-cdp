/**
 * WHAT   `CopilotPanel`: type a sentence, watch the answer stream in, read what was understood,
 *        see the change as a diff, then accept or reject it.
 * WHY    The same panel serves two places: the /copilot page (creates a new draft segment) and
 *        the segment editor (replaces the rules being edited). The caller decides what "accept"
 *        means through one callback.
 * TOPIC  Streaming UI (partial text, Stop); human-in-the-loop for generated changes; accessible
 *        live status; inversion of control through props (`onAccept`, `engine`).
 * HOW    - `useCopilot` owns the state machine; this component only renders each state.
 *        - The status line is an aria-live region that changes once per STATE, never per token,
 *          so a screen reader is not flooded.
 *        - Only a `ready` state (the guard passed) shows the diff and the Accept button.
 *        - "Answer quality" makes the local engine return a bad answer, to show the guard refuse it.
 * TRADE-OFF  The panel always replaces the WHOLE tree. Merging a proposal into an existing tree
 *        is harder to explain and to undo; replacing is one undo step in the editor.
 * SAY IT "Generated changes are proposals: the user sees a validated diff and must accept it."
 * SEE    apps/portal/src/features/copilot/hooks/useCopilot.ts, apps/portal/src/features/copilot/components/DiffView.tsx,
 *        apps/portal/src/features/copilot/README.md
 */
import { fieldLabel, type CopilotNote } from '@atlas/domain/copilot';
import { assertNever } from '@atlas/domain/core';
import type { SegmentGroup } from '@atlas/domain/segments';
import { Button, Label, Select, Textarea } from '@atlas/ui';
import { Check, Info, Sparkles, Square, X } from 'lucide-react';
import { useId, useState, type SubmitEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { localEngine } from '../engine/local-engine.ts';
import type { GuardProblem } from '../engine/guard.ts';
import { ANSWER_QUALITIES, type AnswerQuality, type CopilotEngine } from '../engine/types.ts';
import { useCopilot, type CopilotState } from '../hooks/useCopilot.ts';
import { DiffView } from './DiffView.tsx';

export interface CopilotPanelProps {
  /** The rules today, for the diff. `null` for a brand-new segment. */
  readonly current: SegmentGroup | null;
  /** Applies a validated tree. May be async (e.g. a POST); the panel shows it as busy. */
  readonly onAccept: (root: SegmentGroup, sentence: string) => void | Promise<void>;
  /** Text of the accept button ("Create draft segment", "Replace the rules"). */
  readonly acceptLabel: string;
  /** When set, Accept is disabled and this text explains why (e.g. a missing permission). */
  readonly acceptDisabledReason?: string | undefined;
  /** Level of the panel's section headings: 2 under a page h1, 3 inside a sheet with an h2 title. */
  readonly headingLevel?: 2 | 3;
  /** Injected for tests; the app uses the local parser engine. */
  readonly engine?: CopilotEngine;
}

const EXAMPLE_KEYS = ['examples.one', 'examples.two', 'examples.three'] as const;

/**
 * The co-pilot panel.
 * @example
 * <CopilotPanel current={null} acceptLabel="Create draft" onAccept={(root) => createDraft(root)} />
 */
export function CopilotPanel({
  current,
  onAccept,
  acceptLabel,
  acceptDisabledReason,
  headingLevel = 2,
  engine = localEngine,
}: CopilotPanelProps) {
  // WHY a prop: heading levels must not skip (axe: heading-order), and the panel lives in two places.
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const { t } = useTranslation('copilot');
  const { state, ask, stop, accept, reset } = useCopilot(engine);
  const [sentence, setSentence] = useState('');
  const [quality, setQuality] = useState<AnswerQuality>('correct');
  const [busy, setBusy] = useState(false);
  const ids = { sentence: useId(), quality: useId(), qualityHelp: useId(), reason: useId() };
  const streaming = state.status === 'streaming';

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sentence.trim()) void ask(sentence.trim(), quality);
  };

  const onAcceptClick = async (root: SegmentGroup, sentence: string) => {
    setBusy(true);
    try {
      await onAccept(root, sentence);
      accept();
    } catch {
      // The caller reports the error (e.g. a toast); the answer stays so the user can retry.
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4">
      <p className="flex items-start gap-2 rounded-md border border-dashed p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          <strong>{t('honest.title')}</strong> {t('honest.body')}
        </span>
      </p>

      <form className="grid gap-3" onSubmit={onSubmit}>
        <div className="grid gap-1.5">
          <Label htmlFor={ids.sentence}>{t('form.sentence')}</Label>
          <Textarea
            id={ids.sentence}
            rows={2}
            value={sentence}
            placeholder={t('examples.one')}
            onChange={(event) => {
              setSentence(event.target.value);
            }}
            onKeyDown={(event) => {
              // Enter sends, Shift+Enter makes a new line (the usual chat convention).
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t('form.tryOne')}</span>
          {EXAMPLE_KEYS.map((key) => (
            <Button
              key={key}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSentence(t(key));
              }}
            >
              {t(key)}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={ids.quality}>{t('form.quality')}</Label>
            <Select<AnswerQuality>
              id={ids.quality}
              aria-describedby={ids.qualityHelp}
              className="w-56"
              value={quality}
              onValueChange={setQuality}
              options={ANSWER_QUALITIES.map((value) => ({ value, label: t(`quality.${value}`) }))}
            />
          </div>
          {streaming ? (
            <Button type="button" variant="outline" onClick={stop}>
              <Square aria-hidden />
              {t('form.stop')}
            </Button>
          ) : (
            <Button type="submit" disabled={!sentence.trim()}>
              <Sparkles aria-hidden />
              {t('form.ask')}
            </Button>
          )}
        </div>
        <p id={ids.qualityHelp} className="text-xs text-muted-foreground">
          {t('form.qualityHelp')}
        </p>
      </form>

      {/* PITFALL: do not put the streamed text in a live region; it would be read token by token. */}
      <p role="status" className="min-h-5 text-sm font-medium">
        {statusText(state, t)}
      </p>

      {state.status !== 'idle' && state.status !== 'failed' ? (
        <>
          <NotesList notes={state.notes} heading={Heading} />
          <div className="grid gap-1.5">
            <Heading id={`${ids.sentence}-answer`} className="text-sm font-semibold">
              {t('answer.heading')}
            </Heading>
            {/* tabIndex: a scrollable box must be reachable by keyboard (axe: scrollable-region-focusable);
                role=region + a name tells the user what they reached. */}
            <pre
              tabIndex={0}
              role="region"
              aria-labelledby={`${ids.sentence}-answer`}
              dir="ltr"
              className="max-h-48 overflow-auto rounded-md border bg-muted p-2 text-start font-mono text-xs"
            >
              {state.text || ' '}
            </pre>
          </div>
        </>
      ) : null}

      {state.status === 'rejected' ? <RejectedBox problem={state.problem} /> : null}

      {state.status === 'ready' ? (
        <section className="grid gap-3" aria-labelledby={`${ids.sentence}-change`}>
          <Heading id={`${ids.sentence}-change`} className="text-sm font-semibold">
            {t('diff.heading')}
          </Heading>
          <DiffView before={current} after={state.root} />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              loading={busy}
              disabled={acceptDisabledReason !== undefined}
              aria-describedby={acceptDisabledReason === undefined ? undefined : ids.reason}
              onClick={() => void onAcceptClick(state.root, state.sentence)}
            >
              <Check aria-hidden />
              {acceptLabel}
            </Button>
            <Button variant="outline" disabled={busy} onClick={reset}>
              <X aria-hidden />
              {t('actions.reject')}
            </Button>
            {acceptDisabledReason === undefined ? null : (
              <span id={ids.reason} className="text-sm text-muted-foreground">
                {acceptDisabledReason}
              </span>
            )}
          </div>
        </section>
      ) : null}

      {state.status === 'accepted' ? (
        <Button variant="outline" className="w-fit" onClick={reset}>
          {t('actions.again')}
        </Button>
      ) : null}
    </div>
  );
}

type T = TFunction<'copilot'>;

function statusText(state: CopilotState, t: T): string {
  switch (state.status) {
    case 'idle':
      return '';
    case 'streaming':
      return t('status.streaming');
    case 'ready':
      return t('status.ready');
    case 'rejected':
      return t('status.rejected');
    case 'stopped':
      return t('status.stopped');
    case 'accepted':
      return t('status.accepted');
    case 'failed':
      return t('status.failed', { message: state.message });
    default:
      return assertNever(state);
  }
}

function NotesList({
  notes,
  heading: Heading,
}: {
  readonly notes: readonly CopilotNote[];
  readonly heading: 'h2' | 'h3';
}) {
  const { t, i18n } = useTranslation('copilot');
  const locale = i18n.language === 'ar' ? 'ar' : 'en';
  if (notes.length === 0) return null;
  return (
    <section className="grid gap-1.5" aria-label={t('notes.heading')}>
      <Heading className="text-sm font-semibold">{t('notes.heading')}</Heading>
      <ul className="grid list-disc gap-1 ps-5 text-sm">
        {notes.map((note, index) => (
          <li key={index}>{noteText(note, t, locale)}</li>
        ))}
      </ul>
    </section>
  );
}

function noteText(note: CopilotNote, t: T, locale: 'en' | 'ar'): string {
  switch (note.kind) {
    case 'recognised':
      return t('notes.recognised', { text: note.text, field: fieldLabel(note.field, locale) });
    case 'defaultWindow':
      return t('notes.defaultWindow', { text: note.text, days: note.days });
    case 'unsupported':
      return t('notes.unsupported', { text: note.text, topic: t(`topics.${note.topic}`) });
    case 'notUnderstood':
      return t('notes.notUnderstood', { words: note.words.join(locale === 'ar' ? '، ' : ', ') });
    case 'orClauses':
      return t('notes.orClauses', { count: note.count });
    default:
      return assertNever(note);
  }
}

function RejectedBox({ problem }: { readonly problem: GuardProblem }) {
  const { t } = useTranslation('copilot');
  return (
    <div role="alert" className="grid gap-1 rounded-md border border-danger bg-danger-soft p-3 text-sm text-danger">
      <p className="font-semibold">{t('rejected.title')}</p>
      {problem.kind === 'notJson' ? (
        <p>{t('rejected.notJson')}</p>
      ) : (
        <ul className="list-disc ps-5">
          {problem.issues.map((issue, index) => (
            <li key={index}>{t(`issues.${issue.code}`)}</li>
          ))}
        </ul>
      )}
      <p>{t('rejected.nothingApplied')}</p>
    </div>
  );
}

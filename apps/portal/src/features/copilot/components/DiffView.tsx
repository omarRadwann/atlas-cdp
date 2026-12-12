/**
 * WHAT   `DiffView`: shows what accepting the co-pilot's answer would change, line by line
 *        (added, removed, unchanged), in the reader's language.
 * WHY    A user must SEE a generated change before it is applied. A diff answers "what will
 *        this do to my segment?" much faster than two trees side by side.
 * TOPIC  Presenting a computed diff accessibly: colour is never the only signal (a +/- sign and
 *        hidden "Added"/"Removed" words), logical properties for RTL indentation.
 * HOW    `segmentToLines` turns each tree into lines with a depth; `diffLines` (an LCS diff in
 *        the domain) marks each line. This component only draws the result, memoised by input.
 * TRADE-OFF  A line diff of the readable text, not a structural tree diff: a moved rule shows as
 *        one removal and one addition. Simple and good enough for small trees.
 * SAY IT "The diff is computed in pure domain code; the component only renders it, with text
 *        markers so it does not rely on colour."
 * SEE    packages/domain/src/copilot/diff.ts, apps/portal/src/features/copilot/components/CopilotPanel.tsx
 */
import { diffLines, segmentToLines } from '@atlas/domain/copilot';
import type { SegmentGroup } from '@atlas/domain/segments';
import { cn } from '@atlas/ui';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export interface DiffViewProps {
  /** The tree today (null when there is nothing yet, e.g. a new segment). */
  readonly before: SegmentGroup | null;
  readonly after: SegmentGroup;
}

/**
 * The change as a list of lines.
 * @example <DiffView before={currentRoot} after={proposedRoot} />
 */
export function DiffView({ before, after }: DiffViewProps) {
  const { t, i18n } = useTranslation('copilot');
  const locale = i18n.language === 'ar' ? 'ar' : 'en';
  // WHY useMemo: the diff is O(n*m); the panel re-renders on every streamed token of a new ask.
  const lines = useMemo(
    () => diffLines(before ? segmentToLines(before, locale) : [], segmentToLines(after, locale)),
    [before, after, locale],
  );
  const added = lines.filter((line) => line.kind === 'added').length;
  const removed = lines.filter((line) => line.kind === 'removed').length;

  return (
    <figure className="grid gap-2">
      <figcaption className="text-sm text-muted-foreground">{t('diff.caption', { added, removed })}</figcaption>
      <ul className="grid gap-0.5 rounded-md border bg-background p-2 font-mono text-xs" aria-label={t('diff.label')}>
        {lines.map((line, index) => (
          <li
            // Lines have no id; the index is stable because the list is rebuilt whole each time.
            key={index}
            className={cn(
              'flex gap-2 rounded-sm px-1 py-0.5',
              line.kind === 'added' && 'bg-success-soft text-success',
              line.kind === 'removed' && 'bg-danger-soft text-danger line-through',
            )}
            style={{ paddingInlineStart: `${line.depth * 1.25 + 0.25}rem` }}
          >
            <span aria-hidden className="w-3 shrink-0">
              {line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}
            </span>
            <span>
              {line.kind === 'same' ? null : <span className="sr-only">{t(`diff.${line.kind}`)} </span>}
              {line.text}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

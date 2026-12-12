/**
 * WHAT   `SegmentSummaryPanel`: the rule tree in plain words, as JSON, as SQL, and a box to
 *        paste JSON back in.
 * WHY    Three readers: a marketer checks the sentence, a developer checks the JSON, an
 *        analyst checks the query. Pasting JSON shows how untrusted input (later: the
 *        co-pilot's output) is validated before it reaches the store.
 * TOPIC  Visitors in action (`segmentToText`, `segmentToQuery`); parsing untrusted input with
 *        `parseSegment` (zod + meaning checks); Tabs.
 * HOW    Text and SQL are derived during render with `useMemo`. "Apply JSON" runs
 *        `JSON.parse` + `parseSegment`; on success the store is reset to the new tree as one
 *        undoable step; on failure the issues are listed and nothing changes.
 * TRADE-OFF  Applying JSON replaces the whole tree. A merge would be friendlier but needs a
 *        diff UI, which the co-pilot stage will build.
 * SAY IT "Everything that enters the store from outside goes through the same parser."
 * SEE    packages/domain/src/segments/text.ts, packages/domain/src/segments/query.ts,
 *        packages/domain/src/segments/validate.ts
 */
import {
  parseSegment,
  segmentToQuery,
  segmentToText,
  type SegmentFieldDef,
  type SegmentGroup,
} from '@atlas/domain/segments';
import { Button, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '@atlas/ui';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAnnouncer } from '@/shared/a11y/useAnnouncer.ts';
import { useBuilderActions } from '../hooks/useBuilder.ts';
import { useLocale } from '../hooks/useFieldCatalog.ts';

export interface SegmentSummaryPanelProps {
  readonly root: SegmentGroup;
  readonly fields: readonly SegmentFieldDef[];
  /** Hide the JSON import box (read-only views). */
  readonly readOnly?: boolean;
}

/**
 * Summary, JSON and SQL views of a rule tree.
 * @example <SegmentSummaryPanel root={root} fields={fields} />
 */
export function SegmentSummaryPanel({ root, fields, readOnly = false }: SegmentSummaryPanelProps) {
  const { t } = useTranslation('segments');
  const locale = useLocale();
  const text = useMemo(() => segmentToText(root, locale, { fields }), [root, locale, fields]);
  const json = useMemo(() => JSON.stringify(root, null, 2), [root]);
  const sql = useMemo(() => segmentToQuery(root), [root]);

  return (
    <Tabs defaultValue="summary" className="grid gap-2">
      <TabsList aria-label={t('summary.heading')}>
        <TabsTrigger value="summary">{t('summary.tabSummary')}</TabsTrigger>
        <TabsTrigger value="json">{t('summary.tabJson')}</TabsTrigger>
      </TabsList>
      <TabsContent value="summary">
        <h3 className="mb-1 text-sm font-medium">{t('summary.heading')}</h3>
        <p className="text-sm leading-relaxed" data-testid="segment-summary">
          {text}
        </p>
      </TabsContent>
      <TabsContent value="json" className="grid gap-3">
        <div>
          <h3 className="mb-1 text-sm font-medium">{t('summary.json')}</h3>
          {/* Scrollable regions must be focusable for keyboard users (axe scrollable-region-focusable). */}
          <pre
            dir="ltr"
            tabIndex={0}
            role="region"
            aria-label={t('summary.json')}
            className="max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs"
          >
            {json}
          </pre>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-medium">{t('summary.sql')}</h3>
          <pre
            dir="ltr"
            tabIndex={0}
            role="region"
            aria-label={t('summary.sql')}
            className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 text-xs"
          >
            {`WHERE ${sql.sql}\n-- params: ${JSON.stringify(sql.params)}`}
          </pre>
        </div>
        {readOnly ? null : <JsonImport fields={fields} />}
      </TabsContent>
    </Tabs>
  );
}

function JsonImport({ fields }: { fields: readonly SegmentFieldDef[] }) {
  const { t } = useTranslation('segments');
  const actions = useBuilderActions();
  const announce = useAnnouncer();
  const id = useId();
  const [draft, setDraft] = useState('');
  const [problems, setProblems] = useState<readonly string[]>([]);

  const apply = () => {
    let data: unknown;
    try {
      data = JSON.parse(draft);
    } catch (error) {
      setProblems([error instanceof Error ? error.message : String(error)]);
      return;
    }
    // Untrusted input: zod checks the shape, then the domain checks the meaning.
    const result = parseSegment(data, { fields });
    if (!result.ok) {
      setProblems(result.error.map((issue) => issue.message));
      return;
    }
    actions.edit('Apply JSON', () => result.value);
    setProblems([]);
    setDraft('');
    announce(t('summary.importOk'));
  };

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {t('summary.importLabel')}
      </label>
      <Textarea
        id={id}
        dir="ltr"
        rows={4}
        className="font-mono text-xs"
        value={draft}
        aria-invalid={problems.length > 0 || undefined}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
      />
      <div>
        <Button size="sm" variant="outline" disabled={draft.trim() === ''} onClick={apply}>
          {t('summary.importApply')}
        </Button>
      </div>
      {problems.length > 0 ? (
        <div role="alert" className="text-xs text-danger">
          <p>{t('summary.importBad')}</p>
          <ul className="list-disc ps-5">
            {problems.slice(0, 5).map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

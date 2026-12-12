/**
 * WHAT   The "Run" tab: the status of the latest run and a table of rows in and out per node.
 * WHY    The canvas shows progress on each node; this table gives the same numbers in one place,
 *        readable by a screen reader, and keeps them after the run.
 * TOPIC  Real-time UI: rendering streamed state; `aria-live` for status changes; `Intl.NumberFormat`.
 * HOW    Reads `run` from the store (updated by `usePipelineRun` from WebSocket events). Rows
 *        follow the run order the server sent in `run-started`. Numbers are formatted for the
 *        current language (Arabic uses Arabic-Indic digits if the locale says so).
 * TRADE-OFF  Only the latest run is kept. A run history would need a list endpoint and storage.
 * SAY IT "Streamed events update one store slice; the table and the nodes are two views of it."
 * SEE    apps/portal/src/features/pipelines/hooks/usePipelineRun.ts
 */
import { Badge, EmptyState } from '@atlas/ui';
import { Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNodeLabels } from '../hooks/useNodeLabels.ts';
import { useEditorStore } from '../store.ts';
import { numberFormat } from '@/shared/lib/intl.ts';

const STATUS_TONE = { running: 'primary', succeeded: 'success', failed: 'danger' } as const;

/**
 * The latest run's details.
 * @example <RunPanel />
 */
export function RunPanel() {
  const { t, i18n } = useTranslation('pipelines');
  const run = useEditorStore((s) => s.run);
  const labels = useNodeLabels();
  const number = numberFormat(i18n.language);

  if (!run) return <EmptyState icon={<Play />} title={t('run.emptyTitle')} description={t('run.emptyDescription')} />;

  return (
    <div className="grid gap-3">
      <p aria-live="polite" className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={STATUS_TONE[run.status]}>{t(`run.status.${run.status}`)}</Badge>
        {run.rowsDelivered === null ? null : (
          <span>{t('run.delivered', { rows: number.format(run.rowsDelivered) })}</span>
        )}
      </p>
      {run.message ? <p className="text-sm text-danger">{run.message}</p> : null}
      <table className="w-full text-sm">
        <caption className="sr-only">{t('run.tableCaption')}</caption>
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="py-1 text-start font-medium">
              {t('run.node')}
            </th>
            <th scope="col" className="py-1 text-end font-medium">
              {t('run.rowsIn')}
            </th>
            <th scope="col" className="py-1 text-end font-medium">
              {t('run.rowsOut')}
            </th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(run.nodes).map(([nodeId, state]) => (
            <tr key={nodeId} className="border-t">
              <th scope="row" className="max-w-32 truncate py-1 text-start font-normal">
                {labels[nodeId] ?? nodeId}
              </th>
              <td className="py-1 text-end tabular-nums">
                {state.rowsIn === null ? t(`runStatus.${state.status}`) : number.format(state.rowsIn)}
              </td>
              <td className="py-1 text-end tabular-nums">
                {state.rowsOut === null ? '' : number.format(state.rowsOut)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

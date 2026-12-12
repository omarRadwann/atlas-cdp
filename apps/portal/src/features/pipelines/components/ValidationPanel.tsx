/**
 * WHAT   The "Problems" list: every validation issue, errors first, each with a "Focus" button
 *        that takes the user to the node.
 * WHY    A red node somewhere on a big canvas is easy to miss. A list is scannable, works with a
 *        screen reader, and the Run button can explain itself ("2 problems").
 * TOPIC  Derived state rendered from context; `aria-live` for changing counts; focus management.
 * HOW    Reads the shared `ValidationContext` (computed once per structural change). Labels are
 *        looked up with `useNodeLabels`, which ignores position changes.
 * TRADE-OFF  We list every issue, even many of the same kind. Grouping would be tidier for big
 *        pipelines; a flat list is clearer for a learning app.
 * SAY IT "Validation results are derived, shown as a list, and every item can move focus to its node."
 * SEE    apps/portal/src/features/pipelines/hooks/useValidation.ts, apps/portal/src/features/pipelines/hooks/useFocusNode.ts
 */
import { Badge, Button, EmptyState } from '@atlas/ui';
import { CircleCheck, Crosshair, Info, TriangleExclamationPoint } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFocusNode } from '../hooks/useFocusNode.ts';
import { useNodeLabels } from '../hooks/useNodeLabels.ts';
import { useValidation } from '../hooks/useValidation.ts';
import { describeIssue } from '../model/issues.ts';

/**
 * The problems list.
 * @example <ValidationPanel />
 */
export function ValidationPanel() {
  const { t } = useTranslation('pipelines');
  const { issues } = useValidation();
  const focusNode = useFocusNode();
  const labels = useNodeLabels();
  const labelOf = (id: string) => labels[id] ?? id;
  const errors = issues.filter((issue) => issue.severity === 'error').length;
  const warnings = issues.length - errors;

  return (
    <div className="grid gap-3">
      <p className="flex flex-wrap gap-2 text-sm" aria-live="polite">
        <Badge tone={errors > 0 ? 'danger' : 'success'}>{t('problems.errors', { count: errors })}</Badge>
        <Badge tone={warnings > 0 ? 'warning' : 'neutral'}>{t('problems.warnings', { count: warnings })}</Badge>
      </p>
      {issues.length === 0 ? (
        <EmptyState
          icon={<CircleCheck />}
          title={t('problems.noneTitle')}
          description={t('problems.noneDescription')}
        />
      ) : (
        <ul className="grid gap-2">
          {issues.map((issue, index) => {
            const message = describeIssue(
              issue,
              labelOf,
              (type) => t(`ports.${type}`),
              (port) => t(`portNames.${port}`),
            );
            const nodeId = 'nodeId' in issue ? issue.nodeId : null;
            return (
              // Issues have no id; code + node + index is unique and stable for one list.
              <li
                key={`${issue.code}-${nodeId ?? ''}-${String(index)}`}
                className="flex items-start gap-2 rounded-md border p-2 text-sm"
              >
                {issue.severity === 'error' ? (
                  <TriangleExclamationPoint
                    className="mt-0.5 size-4 shrink-0 text-danger"
                    aria-label={t('problems.error')}
                    role="img"
                  />
                ) : (
                  <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-label={t('problems.warning')} role="img" />
                )}
                <span className="min-w-0 flex-1">{t(message.key, { ...message.values })}</span>
                {nodeId ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      focusNode(nodeId);
                    }}
                    aria-label={t('problems.focus', { node: labelOf(nodeId) })}
                  >
                    <Crosshair aria-hidden />
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * WHAT   `AudienceEstimate`: the live "about N customers" card next to the builder.
 * WHY    The count is the feedback loop of segment building: change a rule, see the audience
 *        grow or shrink. It must be honest about being an estimate and about being stale.
 * TOPIC  Loading / stale / error states; `aria-live` for numbers that change; `Intl.NumberFormat`.
 * HOW    While a newer estimate loads, the old number stays visible but dimmed and the card
 *        is `aria-busy`. A separate visually hidden live region announces the number only
 *        when it is settled, so screen readers do not read every intermediate value.
 *        Numbers are formatted with `Intl` in the current language.
 * TRADE-OFF  Keeping the old number (instead of a spinner) avoids layout jumps but could
 *        mislead; the dimming and "Updating…" label make the staleness visible.
 * SAY IT "Show stale data dimmed while fresh data loads, and announce only the settled value."
 * SEE    apps/portal/src/features/segments/hooks/useAudienceEstimate.ts
 */
import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton, cn } from '@atlas/ui';
import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { useAudienceEstimate } from '../hooks/useAudienceEstimate.ts';
import { numberFormat } from '@/shared/lib/intl.ts';

export interface AudienceEstimateProps {
  readonly result: ReturnType<typeof useAudienceEstimate>;
  readonly valid: boolean;
}

/**
 * The estimate card.
 * @example <AudienceEstimate result={useAudienceEstimate(root, { isValid })} valid={valid} />
 */
export function AudienceEstimate({ result, valid }: AudienceEstimateProps) {
  const { t, i18n } = useTranslation('segments');
  const format = numberFormat(i18n.language);
  const { estimate, isStale, isLoading, error } = result;

  let body;
  if (!valid) {
    body = <p className="text-sm text-muted-foreground">{t('estimate.invalid')}</p>;
  } else if (error && !estimate) {
    body = (
      <div role="alert" className="grid gap-2 text-sm">
        <p className="text-danger">{t('estimate.error')}</p>
        <Button variant="outline" size="sm" onClick={() => void result.refetch()}>
          {t('estimate.retry')}
        </Button>
      </div>
    );
  } else if (isLoading || !estimate) {
    body = <Skeleton className="h-10 w-40" />;
  } else {
    body = (
      <div className={cn('grid gap-1 transition-opacity', isStale && 'opacity-50')} data-testid="estimate-value">
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums">{format.format(estimate.count)}</span>
          <span className="text-sm text-muted-foreground">{t('estimate.customers')}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {t('estimate.ofTotal', { total: format.format(estimate.total), scanned: format.format(estimate.scanned) })}
        </p>
      </div>
    );
  }

  return (
    <Card aria-busy={isStale && valid}>
      <CardHeader className="flex-row items-center gap-2">
        <Users className="size-4 text-muted-foreground" aria-hidden />
        <CardTitle as="h3" className="text-base">
          {t('estimate.heading')}
        </CardTitle>
        {valid && isStale ? (
          <span className="ms-auto text-xs text-muted-foreground">{t('estimate.updating')}</span>
        ) : null}
      </CardHeader>
      <CardContent>{body}</CardContent>
      {/* Announce only settled numbers: a polite region that changes once per result. */}
      <p aria-live="polite" className="sr-only">
        {valid && estimate && !isStale ? t('estimate.announce', { count: format.format(estimate.count) }) : ''}
      </p>
    </Card>
  );
}

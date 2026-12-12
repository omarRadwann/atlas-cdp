/**
 * WHAT   The four KPI tiles: events per second (live, from the socket) and active profiles,
 *        match rate, error rate (server summary for the chosen range), each with a delta.
 * WHY    KPIs are the first thing people read. They mix two sources of truth: the live
 *        stream and a polled summary. The tile does not care which; it gets numbers.
 * TOPIC  Mixing stream state and server state; throttled re-renders; accessible deltas
 *        (colour is never the only signal); `Intl` number formats.
 * HOW    - The live tile uses `useLiveValue(store, selectRates, 1000)`: one render per second
 *          at most (0 in naive mode, so the reader sees the cost).
 *        - Summary tiles use `useQuery(summaryQuery(...))` with skeletons while loading and one
 *          error block with a retry button.
 *        - `Delta` shows an arrow, a signed percent, a tone, and a hidden sentence for screen
 *          readers. For the error rate "up" is bad, so the tone flips.
 * TRADE-OFF  The live rate is an average over 10 seconds: steady to read, but it reacts to a
 *        rate change about 10 seconds late.
 * SAY IT "Throttle what humans read; one update per second is plenty for a KPI."
 * SEE    apps/portal/src/features/live-dashboard/selectors.ts, apps/portal/src/features/live-dashboard/api.ts
 */
import { percentChange, type MetricsRange } from '@atlas/domain/live-dashboard';
import { Badge, Card, CardContent, CardHeader, CardTitle, ErrorState, Skeleton, VisuallyHidden } from '@atlas/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Radio } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { summaryQuery } from '../api.ts';
import { useLiveValue } from '../hooks/useLiveValue.ts';
import { useRenderCount } from '../hooks/useLivePipeline.ts';
import { getFormatters } from '../lib/format.ts';
import { useLiveRuntime } from '../runtime.ts';
import { selectRates } from '../selectors.ts';

/** KPI tiles throttle to one render per second in batched mode. */
export const KPI_THROTTLE_MS = 1000;

interface DeltaProps {
  readonly change: number | null;
  /** True when a rise is good news (events), false when it is bad (error rate). */
  readonly upIsGood: boolean;
  readonly language: string;
}

/**
 * Arrow + signed percent + a sentence for screen readers.
 * @example <Delta change={0.12} upIsGood language="en" />
 */
export function Delta({ change, upIsGood, language }: DeltaProps) {
  const { t } = useTranslation('live-dashboard');
  if (change === null) return <span className="text-xs text-muted-foreground">{t('kpi.noDelta')}</span>;
  const f = getFormatters(language);
  const up = change > 0;
  const flat = Math.abs(change) < 0.0005;
  const good = flat ? null : up === upIsGood;
  const tone = good === null ? 'neutral' : good ? 'success' : 'danger';
  const text = f.signedPercent.format(change);
  return (
    <Badge tone={tone}>
      {flat ? null : up ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
      <span aria-hidden>{text}</span>
      <VisuallyHidden>
        {t(flat ? 'kpi.deltaFlat' : up ? 'kpi.deltaUp' : 'kpi.deltaDown', { value: text })}
      </VisuallyHidden>
    </Badge>
  );
}

function Tile({ title, value, footer, live }: { title: string; value: ReactNode; footer: ReactNode; live?: boolean }) {
  const { t } = useTranslation('live-dashboard');
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 pb-1">
        <CardTitle as="h3" className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        {live ? (
          <Badge tone="primary">
            <Radio className="size-3" aria-hidden />
            {t('kpi.live')}
          </Badge>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-1">
        {/* A div, not a p: the loading skeleton is a div and cannot sit inside a paragraph. */}
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">{footer}</div>
      </CardContent>
    </Card>
  );
}

function LiveRateTile({ naive, language }: { naive: boolean; language: string }) {
  const { t } = useTranslation('live-dashboard');
  const { store, meter } = useLiveRuntime();
  const rates = useLiveValue(store, selectRates, naive ? 0 : KPI_THROTTLE_MS);
  useRenderCount(meter, 'kpi');
  const f = getFormatters(language);
  return (
    <Tile
      live
      title={t('metric.eventsPerSecond')}
      value={f.decimal.format(rates.current)}
      footer={
        <>
          <Delta change={percentChange(rates.current, rates.previous)} upIsGood language={language} />
          <span>{t('kpi.vsPrevious10s')}</span>
        </>
      }
    />
  );
}

/**
 * The KPI row.
 * @example <KpiTiles range="1h" naive={false} />
 */
export function KpiTiles({ range, naive }: { range: MetricsRange; naive: boolean }) {
  const { t, i18n } = useTranslation('live-dashboard');
  const http = useHttpClient();
  const summary = useQuery(summaryQuery(http, range));
  const language = i18n.language;
  const f = getFormatters(language);
  const kpis = summary.data?.kpis;

  const summaryTile = (key: 'activeProfiles' | 'matchRate' | 'errorRate', format: (n: number) => string) => {
    const kpi = kpis?.[key];
    return (
      <Tile
        key={key}
        title={t(`metric.${key}`)}
        value={
          kpi ? (
            format(kpi.value)
          ) : summary.isError ? (
            // An em dash, not a skeleton: the error block below explains why.
            <>
              <span aria-hidden>—</span>
              <VisuallyHidden>{t('states.noValue')}</VisuallyHidden>
            </>
          ) : (
            <>
              <Skeleton className="h-8 w-24" />
              <VisuallyHidden>{t('states.loading')}</VisuallyHidden>
            </>
          )
        }
        footer={
          kpi ? (
            <>
              <Delta
                change={percentChange(kpi.value, kpi.previous)}
                upIsGood={key !== 'errorRate'}
                language={language}
              />
              <span>{t('kpi.vsPreviousRange', { range: t(`range.${range}`) })}</span>
            </>
          ) : null
        }
      />
    );
  };

  return (
    <section aria-labelledby="kpi-title" className="grid gap-3">
      <h2 id="kpi-title" className="sr-only">
        {t('kpi.title')}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <LiveRateTile naive={naive} language={language} />
        {summaryTile('activeProfiles', (n) => f.integer.format(n))}
        {summaryTile('matchRate', (n) => f.percentValue(n))}
        {summaryTile('errorRate', (n) => f.percentValue(n))}
      </div>
      {summary.isError ? (
        <ErrorState
          title={t('states.summaryError')}
          description={summary.error.message}
          retryLabel={t('states.retry')}
          onRetry={() => void summary.refetch()}
        />
      ) : null}
    </section>
  );
}

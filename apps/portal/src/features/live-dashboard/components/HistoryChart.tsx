/**
 * WHAT   The history chart: one metric over the chosen range (15 minutes to 7 days),
 *        downsampled with LTTB to about one point per pixel, with "points in vs drawn".
 * WHY    The server sends up to 10,080 points. A 600-pixel chart cannot show more than ~600,
 *        and drawing all of them wastes time on every resize and hover.
 * TOPIC  LTTB downsampling (`@atlas/domain/live-dashboard`); `useMemo` for expensive pure
 *        work; measuring an element with `ResizeObserver`; time axes in the user's zone.
 * HOW    - `useQuery(timeseriesQuery(metric, range))` loads raw points (cached per key).
 *        - The container width (ResizeObserver) sets the LTTB threshold, clamped 200-1200.
 *        - `useMemo` recomputes the downsample only when the data or the width changes,
 *          not on every render.
 *        - Axis labels use `Intl.DateTimeFormat` without a time zone: UTC data, local display.
 * TRADE-OFF  Downsampling on the client still downloads every raw point. A server-side
 *        downsample (or pre-aggregated rollups) saves bandwidth; here the client step is the
 *        lesson, and the payload is a few hundred kB at most.
 * SAY IT "Downsample to the pixel width with LTTB; drawing more points than pixels is wasted work."
 * SEE    packages/domain/src/live-dashboard/lttb.ts, apps/portal/src/features/live-dashboard/api.ts
 */
import { METRIC_KEYS, lttb, type MetricKey, type MetricsRange } from '@atlas/domain/live-dashboard';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Label,
  Select,
  Skeleton,
} from '@atlas/ui';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { timeseriesQuery } from '../api.ts';
import type { ChartOption } from '../charts/echarts.ts';
import { useEChart, type ChartPalette } from '../charts/useEChart.ts';
import { getFormatters } from '../lib/format.ts';

const MIN_POINTS = 200;
const MAX_POINTS = 1200;

/** Clamps the chart width in pixels to an LTTB threshold: about one point per pixel. */
function thresholdForWidth(width: number): number {
  return Math.round(Math.min(MAX_POINTS, Math.max(MIN_POINTS, width)));
}

/**
 * The history chart card.
 * @example <HistoryChart range="24h" metric="errorRate" onMetricChange={setMetric} />
 */
export function HistoryChart({
  range,
  metric,
  onMetricChange,
}: {
  range: MetricsRange;
  metric: MetricKey;
  onMetricChange: (metric: MetricKey) => void;
}) {
  const { t, i18n } = useTranslation('live-dashboard');
  const http = useHttpClient();
  const series = useQuery(timeseriesQuery(http, metric, range));
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const language = i18n.language;
  const f = getFormatters(language);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(w);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const threshold = thresholdForWidth(width);
  const raw = series.data?.points;
  // WHY useMemo: LTTB walks every raw point (up to 10,080). Do it when data or width change,
  // not when an unrelated prop or the language changes.
  const drawn = useMemo(() => (raw ? lttb(raw, threshold) : []), [raw, threshold]);

  const buildOption = useCallback(
    (p: ChartPalette): ChartOption => {
      const formatters = getFormatters(language);
      const longRange = range === '24h' || range === '7d';
      return {
        animation: false,
        grid: { left: 8, right: 16, top: 16, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
        tooltip: { trigger: 'axis' },
        xAxis: {
          type: 'time',
          axisLabel: {
            color: p.muted,
            hideOverlap: true,
            formatter: (value: number) => (longRange ? formatters.dateTime : formatters.time).format(value),
          },
          axisLine: { lineStyle: { color: p.border } },
        },
        yAxis: {
          type: 'value',
          scale: true,
          axisLabel: { color: p.muted, formatter: (value: number) => formatters.decimal.format(value) },
          splitLine: { lineStyle: { color: p.border } },
        },
        series: [
          {
            id: 'history',
            type: 'line',
            showSymbol: false,
            lineStyle: { color: p.primary, width: 1.5 },
            itemStyle: { color: p.primary },
            data: [],
          },
        ],
      };
    },
    [language, range],
  );
  const chartRef = useEChart(containerRef, buildOption);

  useEffect(() => {
    chartRef.current?.setOption({
      // ECharts wants mutable arrays; LTTB returns readonly tuples we never change, so copy.
      series: [{ id: 'history', name: t(`metric.${metric}`), data: drawn.map(([x, y]) => [x, y]) }],
    });
  }, [chartRef, buildOption, drawn, metric, t]);

  const options = METRIC_KEYS.map((key) => ({ value: key, label: t(`metric.${key}`) }));
  const isEmpty = series.isSuccess && series.data.points.length === 0;

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle as="h2" className="text-base">
            {t('history.title')}
          </CardTitle>
          <CardDescription>{t('history.description', { range: t(`range.${range}`) })}</CardDescription>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="history-metric" className="text-xs">
            {t('history.metric')}
          </Label>
          <Select<MetricKey>
            id="history-metric"
            className="w-44"
            value={metric}
            onValueChange={onMetricChange}
            options={options}
          />
        </div>
      </CardHeader>
      <CardContent className="grid gap-2">
        <div className="relative">
          <div
            ref={containerRef}
            dir="ltr"
            role="img"
            aria-label={t('history.label', { metric: t(`metric.${metric}`), range: t(`range.${range}`) })}
            className="h-56 w-full"
          />
          {series.isPending ? <Skeleton className="absolute inset-0" /> : null}
          {isEmpty ? (
            <div className="absolute inset-0 grid place-items-center bg-surface">
              <EmptyState title={t('history.empty')} />
            </div>
          ) : null}
        </div>
        {series.isError ? (
          <ErrorState
            title={t('states.historyError')}
            description={series.error.message}
            retryLabel={t('states.retry')}
            onRetry={() => void series.refetch()}
          />
        ) : null}
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {raw
            ? t('history.points', { in: f.integer.format(raw.length), drawn: f.integer.format(drawn.length) })
            : t('states.loading')}
        </p>
      </CardContent>
    </Card>
  );
}

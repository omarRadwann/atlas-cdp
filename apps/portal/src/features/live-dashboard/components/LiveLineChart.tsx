/**
 * WHAT   The streaming line chart: events per second over a sliding 60-second window,
 *        drawn on canvas with ECharts.
 * WHY    This is the "no React re-render per point" part of the pipeline. New points reach
 *        the canvas through a store subscription and `setOption`, never through React state.
 * TOPIC  Imperative chart updates from a store subscription; sliding windows; canvas charts;
 *        accessible text for a canvas.
 * HOW    - `useEChart` creates the chart once (base option: axes, colours, an empty series).
 *        - An effect subscribes to the store. When `version` moves, `draw()` reads the
 *          60-second window from `SecondBuckets` and calls
 *          `setOption({ series: [{ id: 'rate', data }] })`: only the changed series, merged
 *          by id. Axes and styles are not sent again.
 *        - React renders this component only when "has data yet" flips (once).
 * TRADE-OFF  The chart draws at most once per store update (about once per frame). A fixed
 *        timer (say every 250 ms) would draw less often, but the window would then move in
 *        visible steps.
 * SAY IT "Stream points into the chart with setOption from a subscription; React never sees them."
 * SEE    apps/portal/src/features/live-dashboard/charts/useEChart.ts, packages/domain/src/live-dashboard/second-buckets.ts
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@atlas/ui';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChartOption } from '../charts/echarts.ts';
import { useEChart, type ChartPalette } from '../charts/useEChart.ts';
import { useRenderCount } from '../hooks/useLivePipeline.ts';
import { useLiveValue } from '../hooks/useLiveValue.ts';
import { getFormatters } from '../lib/format.ts';
import { useLiveRuntime } from '../runtime.ts';
import { selectHasData } from '../selectors.ts';

/** Width of the sliding window. */
export const WINDOW_SECONDS = 60;

/**
 * The live events-per-second chart.
 * @example <LiveLineChart />
 */
export function LiveLineChart({ className }: { className?: string }) {
  const { t, i18n } = useTranslation('live-dashboard');
  const { store, meter } = useLiveRuntime();
  const containerRef = useRef<HTMLDivElement>(null);
  const hasData = useLiveValue(store, selectHasData);
  const language = i18n.language;
  useRenderCount(meter, 'lineChart');

  // WHY useCallback: useEChart rebuilds the chart when this function changes (language only).
  const buildOption = useCallback(
    (p: ChartPalette): ChartOption => {
      const f = getFormatters(language);
      return {
        // Animations would fight the stream: each update would start a new tween.
        animation: false,
        grid: { left: 8, right: 16, top: 16, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
        tooltip: { trigger: 'axis' },
        xAxis: {
          type: 'time',
          axisLabel: {
            color: p.muted,
            hideOverlap: true,
            formatter: (value: number) => f.timeWithSeconds.format(value),
          },
          axisLine: { lineStyle: { color: p.border } },
          splitLine: { show: false },
        },
        yAxis: {
          type: 'value',
          minInterval: 1,
          axisLabel: { color: p.muted, formatter: (value: number) => f.integer.format(value) },
          splitLine: { lineStyle: { color: p.border } },
        },
        series: [
          {
            id: 'rate',
            name: t('metric.eventsPerSecond'),
            type: 'line',
            showSymbol: false,
            lineStyle: { color: p.primary, width: 2 },
            itemStyle: { color: p.primary },
            areaStyle: { color: p.primary, opacity: 0.12 },
            data: [],
          },
        ],
      };
    },
    [language, t],
  );
  const chartRef = useEChart(containerRef, buildOption);

  useEffect(() => {
    const draw = () => {
      const data = store.getState().data.perSecond.window(Date.now(), WINDOW_SECONDS);
      // Only the series that changed, matched by id. ECharts merges it into the chart.
      chartRef.current?.setOption({ series: [{ id: 'rate', data }] });
    };
    draw();
    return store.subscribe((state, previous) => {
      if (state.version !== previous.version) draw();
    });
    // buildOption is a dependency on purpose: a rebuilt chart needs its data drawn again.
  }, [store, chartRef, buildOption]);

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          {t('lineChart.title')}
        </CardTitle>
        <CardDescription>{t('lineChart.description', { seconds: WINDOW_SECONDS })}</CardDescription>
      </CardHeader>
      <CardContent className="relative">
        {/* Charts keep time flowing left to right, also in Arabic (a common convention). */}
        <div ref={containerRef} dir="ltr" role="img" aria-label={t('lineChart.label')} className="h-56 w-full" />
        {hasData ? null : (
          <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
            {t('states.waiting')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

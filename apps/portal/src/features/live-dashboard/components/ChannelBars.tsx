/**
 * WHAT   Events by channel (web, mobile, email, store) as live horizontal bars.
 * WHY    Shows the running totals from the snapshot plus every event since, and teaches a
 *        second way to limit work: a time throttle inside the store subscription.
 * TOPIC  Imperative chart updates; throttling a subscription; translated category labels;
 *        a text alternative (a hidden table) for a canvas chart.
 * HOW    The store subscription redraws at most every 250 ms (every change in naive mode).
 *        Bars use `setOption({ series: [{ id, data }] })` like the line chart. A visually
 *        hidden list repeats the numbers for screen readers, updated once per second.
 * TRADE-OFF  Totals since server start can be large and dwarf recent changes; a "last 60 s"
 *        breakdown would show movement better but needs per-channel buckets.
 * SAY IT "Throttle inside the subscription: the data stays exact, only the drawing is rate-limited."
 * SEE    apps/portal/src/features/live-dashboard/components/LiveLineChart.tsx
 */
import { CHANNELS } from '@atlas/domain';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, VisuallyHidden } from '@atlas/ui';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChartOption } from '../charts/echarts.ts';
import { useEChart, type ChartPalette } from '../charts/useEChart.ts';
import { useRenderCount } from '../hooks/useLivePipeline.ts';
import { useLiveValue } from '../hooks/useLiveValue.ts';
import { getFormatters } from '../lib/format.ts';
import { useLiveRuntime } from '../runtime.ts';
import { selectChannelCounts } from '../selectors.ts';

/** Minimum time between two bar redraws in batched mode. */
export const BARS_THROTTLE_MS = 250;

/**
 * The channel bar chart.
 * @example <ChannelBars naive={false} />
 */
export function ChannelBars({ naive }: { naive: boolean }) {
  const { t, i18n } = useTranslation('live-dashboard');
  const { store, meter } = useLiveRuntime();
  const containerRef = useRef<HTMLDivElement>(null);
  const language = i18n.language;
  // Text alternative for screen readers: once per second is plenty.
  const counts = useLiveValue(store, selectChannelCounts, naive ? 0 : 1000);
  useRenderCount(meter, 'channelBars');

  const buildOption = useCallback(
    (p: ChartPalette): ChartOption => {
      const f = getFormatters(language);
      return {
        animation: false,
        grid: { left: 8, right: 24, top: 8, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        xAxis: {
          type: 'value',
          axisLabel: { color: p.muted, formatter: (value: number) => f.compact.format(value) },
          splitLine: { lineStyle: { color: p.border } },
        },
        yAxis: {
          type: 'category',
          data: CHANNELS.map((c) => t(`channel.${c}`)),
          axisLabel: { color: p.foreground },
          axisLine: { lineStyle: { color: p.border } },
        },
        series: [
          {
            id: 'channels',
            name: t('bars.title'),
            type: 'bar',
            itemStyle: { color: p.primary, borderRadius: 4 },
            data: [],
          },
        ],
      };
    },
    [language, t],
  );
  const chartRef = useEChart(containerRef, buildOption);

  useEffect(() => {
    let last = 0;
    const draw = () => {
      const byChannel = store.getState().data.byChannel;
      chartRef.current?.setOption({ series: [{ id: 'channels', data: CHANNELS.map((c) => byChannel[c]) }] });
    };
    draw();
    return store.subscribe((state, previous) => {
      if (state.version === previous.version) return;
      const now = performance.now();
      if (!naive && now - last < BARS_THROTTLE_MS) return;
      last = now;
      draw();
    });
  }, [store, chartRef, buildOption, naive]);

  const f = getFormatters(language);
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          {t('bars.title')}
        </CardTitle>
        <CardDescription>{t('bars.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <div ref={containerRef} dir="ltr" aria-hidden className="h-56 w-full" />
        <VisuallyHidden>
          <ul aria-label={t('bars.title')}>
            {CHANNELS.map((c) => (
              <li key={c}>
                {t(`channel.${c}`)}: {f.integer.format(counts[c])}
              </li>
            ))}
          </ul>
        </VisuallyHidden>
      </CardContent>
    </Card>
  );
}

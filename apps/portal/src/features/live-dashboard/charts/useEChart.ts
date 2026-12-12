/**
 * WHAT   `useEChart`: creates an ECharts canvas chart in a div, keeps it sized and themed,
 *        and disposes it on unmount. Returns a ref to the chart for imperative updates.
 * WHY    A live chart must NOT be React state: re-rendering React for each new point is the
 *        slow path. React owns the container; the chart is an external object we drive with
 *        `setOption` from effects and store subscriptions.
 * TOPIC  Integrating an imperative library with React: refs, effects with cleanup,
 *        `ResizeObserver`, `MutationObserver` (theme switch), reading CSS variables.
 * HOW    - On mount: `createChart(div)`, then `setOption(buildOption(palette))`.
 *        - `buildOption` must be stable (useCallback). When it changes (e.g. the language),
 *          the chart is rebuilt; consumers list `buildOption` in their own effect deps so
 *          they redraw their data on the new chart.
 *        - Colours come from the design tokens (`--primary`, `--border`...), read at runtime,
 *          so the brand colour picker and dark mode recolour the canvas too.
 * TRADE-OFF  The chart lives outside React, so React DevTools cannot show its state and we
 *        must clean it up by hand. That is the usual price of a canvas library.
 * SAY IT "React owns the container, the chart is an external object updated imperatively from effects."
 * SEE    apps/portal/src/features/live-dashboard/charts/echarts.ts, learn/react-internals/refs-and-effect-cleanup
 */
import { useEffect, useRef, type RefObject } from 'react';
import { createChart, type ChartInstance, type ChartOption } from './echarts.ts';

export interface ChartPalette {
  readonly primary: string;
  readonly foreground: string;
  readonly muted: string;
  readonly border: string;
  readonly success: string;
  readonly warning: string;
  readonly danger: string;
}

/**
 * Reads the current theme colours from CSS variables on <html>.
 * @example const palette = readPalette(); palette.primary // '#4f46e5'
 */
export function readPalette(): ChartPalette {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    primary: read('--primary', '#4f46e5'),
    foreground: read('--foreground', '#0f172a'),
    muted: read('--muted-foreground', '#475569'),
    border: read('--border', '#e2e8f0'),
    success: read('--success', '#15803d'),
    warning: read('--warning', '#a16207'),
    danger: read('--danger', '#b91c1c'),
  };
}

/**
 * Mounts a chart in `containerRef` and returns a ref to it (null until mounted).
 * @example
 * const containerRef = useRef<HTMLDivElement>(null);
 * const chartRef = useEChart(containerRef, buildOption);
 * useEffect(() => { chartRef.current?.setOption({ series: [{ id: 'a', data }] }); }, [chartRef, buildOption, data]);
 */
export function useEChart(
  containerRef: RefObject<HTMLDivElement | null>,
  buildOption: (palette: ChartPalette) => ChartOption,
): RefObject<ChartInstance | null> {
  const chartRef = useRef<ChartInstance | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const chart = createChart(element);
    chart.setOption(buildOption(readPalette()));
    chartRef.current = chart;

    const resize = new ResizeObserver(() => {
      chart.resize();
    });
    resize.observe(element);

    // Theme or brand colour changes set a class or inline style on <html>: recolour.
    const theme = new MutationObserver(() => {
      chart.setOption(buildOption(readPalette()));
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });

    return () => {
      resize.disconnect();
      theme.disconnect();
      chartRef.current = null;
      // PITFALL: forgetting dispose leaks the canvas, its listeners and its animation timers.
      chart.dispose();
    };
  }, [containerRef, buildOption]);

  return chartRef;
}

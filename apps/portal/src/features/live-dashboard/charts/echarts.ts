/**
 * WHAT   The one place that imports ECharts: registers only the parts we use and exports a
 *        typed option type and `createChart`.
 * WHY    Full ECharts is about 1 MB. The modular entry (`echarts/core` + `use([...])`) ships
 *        only line and bar charts, the grid, the tooltip and the canvas renderer. Keeping all
 *        imports here also gives tests one module to replace with a fake (jsdom has no canvas).
 * TOPIC  Tree-shaking with a modular library; canvas vs SVG rendering; an Adapter seam for tests.
 * HOW    `use([...])` registers features once at module load. `ComposeOption<...>` builds an
 *        option type that allows only the registered parts, so a typo in an option key or a
 *        chart type we did not register fails the type check.
 *        Vite puts `echarts` and `zrender` in their own chunk (vite.config.ts), and this file
 *        is only imported from the lazy dashboard route.
 * TRADE-OFF  Canvas draws thousands of points fast but is one opaque image for screen readers,
 *        so every chart also needs a text alternative. SVG is easier to style and inspect but
 *        slows down with many points.
 * SAY IT "Import the modular ECharts build, register only what you draw, and keep the library behind one module."
 * SEE    apps/portal/src/features/live-dashboard/charts/useEChart.ts, learn/performance/canvas-svg-dom
 */
import { BarChart, LineChart, type BarSeriesOption, type LineSeriesOption } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  type GridComponentOption,
  type TooltipComponentOption,
} from 'echarts/components';
import { init, use, type ComposeOption, type EChartsType } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

use([LineChart, BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

/** Options limited to what we registered. */
export type ChartOption = ComposeOption<
  LineSeriesOption | BarSeriesOption | GridComponentOption | TooltipComponentOption
>;

/** The small part of an ECharts instance the dashboard uses (easy to fake in tests). */
export type ChartInstance = Pick<EChartsType, 'setOption' | 'resize' | 'dispose'>;

/**
 * Creates a canvas chart inside `element`.
 * @example const chart = createChart(div); chart.setOption(option);
 */
export function createChart(element: HTMLElement): ChartInstance {
  return init(element, undefined, { renderer: 'canvas' });
}

/**
 * WHAT   The fit-view settings the pipeline canvas uses on load, after "Tidy" and after an import.
 * WHY    After a tidy the leftmost node touched the canvas edge. The cause: we passed
 *        `padding: 0.2`, which older React Flow read as "20 %". React Flow 12.5+ (and 13) reads a
 *        plain number as PIXELS, and floors it, so 0.2 became 0 px of padding.
 * TOPIC  React Flow: `fitView` options and the `Padding` type (`number` = px, `'10%'`, or per side).
 * HOW    One shared constant with a unit in the string, so the meaning is clear and the same
 *        value is used by the initial fit and by every `fitView()` call.
 * TRADE-OFF  A percentage scales with the canvas size; a fixed px value would look the same on
 *        every screen but feels cramped on big screens. We chose a percentage.
 * SAY IT "In React Flow 13 a bare number for padding means pixels; write '10%' when you mean a ratio."
 * SEE    apps/portal/src/features/pipelines/components/PipelineCanvas.tsx, apps/portal/src/features/pipelines/components/PipelineEditor.tsx
 */
import type { FitViewOptions } from '@xyflow/react';

// PITFALL: `padding: 0.2` is 0.2 px (floored to 0), not 20 %. Always give a unit.
/** Space around the pipeline when the view is fitted: 10 % of the canvas on each side. */
export const FIT_VIEW_PADDING = '10%';

/** Options for the first fit (the `fitView` prop): padding plus a zoom cap, so tiny pipelines are not huge. */
export const INITIAL_FIT_VIEW_OPTIONS = { padding: FIT_VIEW_PADDING, maxZoom: 1.1 } satisfies FitViewOptions;

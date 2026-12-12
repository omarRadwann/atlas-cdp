/**
 * WHAT   The renderer registry: the two `GraphRenderer` implementations, each loaded lazily.
 * WHY    React Flow is a large library. A user who only opens the canvas view should not
 *        download it, and the other way round. Lazy components give each renderer its own chunk.
 * TOPIC  Code splitting with `React.lazy` and dynamic `import()`; registry pattern; Liskov
 *        substitution (both entries satisfy `GraphRendererDefinition`).
 * HOW    Each entry has an id, a label key, a node limit and a lazy component. Pages render
 *        `<definition.Component {...props} />` inside a Suspense boundary.
 *        The limits are design choices for this demo, not measured numbers: the DOM renderer
 *        is offered up to 2,000 nodes so the reader can feel it slow down.
 * TRADE-OFF  Lazy loading adds a short wait the first time a renderer is shown (Suspense shows
 *        a spinner). Prefetching on hover of the toggle would hide it; we keep it simple.
 * SAY IT "Each renderer is a lazy chunk behind the same interface; the page picks one by id."
 * SEE    apps/portal/src/features/identity-graph/renderers/types.ts, learn/performance/code-splitting
 */
import { lazy } from 'react';
import type { GraphRendererDefinition, RendererId } from './types.ts';

export const RENDERERS = {
  'react-flow': {
    id: 'react-flow',
    labelKey: 'renderer.react-flow',
    maxNodes: 2_000,
    Component: lazy(() => import('./flow/FlowRenderer.tsx').then((module) => ({ default: module.FlowRenderer }))),
  },
  canvas: {
    id: 'canvas',
    labelKey: 'renderer.canvas',
    maxNodes: 10_000,
    Component: lazy(() => import('./canvas/CanvasRenderer.tsx').then((module) => ({ default: module.CanvasRenderer }))),
  },
} as const satisfies Record<RendererId, GraphRendererDefinition>;

/**
 * Narrows a string (for example a URL search param) to a renderer id.
 * @example const id = isRendererId(raw) ? raw : 'canvas';
 */
export function isRendererId(value: unknown): value is RendererId {
  return typeof value === 'string' && Object.hasOwn(RENDERERS, value);
}

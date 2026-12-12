/**
 * WHAT   The `GraphRenderer` contract: the props every renderer accepts, and the renderer
 *        registry entry (id, node limit, lazy component).
 * WHY    The plan asks for two renderers (React Flow in the DOM, and canvas) behind ONE
 *        interface, so the page can swap them and the reader can compare them on the same data.
 * TOPIC  Liskov substitution principle; interface segregation (small props); dependency
 *        inversion (pages depend on this type, not on React Flow or the canvas code).
 * HOW    A renderer gets the graph, a positions array, the selected id, and callbacks. It
 *        owns its own camera (pan/zoom), hit testing and keyboard model. Optional props
 *        (`onExpand`, `virtualize`) are capabilities a page may use or not.
 *        `focusRequest` is an event as data: a new `nonce` means "move the camera to this node".
 * TRADE-OFF  A shared contract hides the strong parts of each library (React Flow could do
 *        drag and connect; the canvas could do WebGL). That is fine: this page only explores.
 * SAY IT "Both renderers honour one props contract, so swapping them is a prop change, not a rewrite."
 * SEE    apps/portal/src/features/identity-graph/renderers/registry.ts, learn/solid/liskov
 */
import type { ComponentType } from 'react';
import type { RenderGraph } from '../model/render-graph.ts';

export interface FocusRequest {
  readonly id: string;
  /** Changes on every request, so asking twice for the same node still moves the camera. */
  readonly nonce: number;
}

export interface RendererStats {
  readonly nodesDrawn: number;
  readonly linksDrawn: number;
  /** Time spent drawing the last frame, in milliseconds (measured with performance.now). */
  readonly drawMs: number;
}

export interface GraphRendererProps {
  readonly graph: RenderGraph;
  /** [x0, y0, x1, y1, ...] centre positions in `graph.nodes` order. */
  readonly positions: Float32Array;
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null) => void;
  /** When given, the renderer offers "expand neighbours" (button, Enter key). */
  readonly onExpand?: ((id: string) => void) | undefined;
  readonly focusRequest?: FocusRequest | null | undefined;
  /** Accessible name of the graph region. */
  readonly label: string;
  /** DOM renderer only: render just the nodes inside the viewport. */
  readonly virtualize?: boolean | undefined;
  /** Canvas renderer only: called after each frame with what was drawn. */
  readonly onStats?: ((stats: RendererStats) => void) | undefined;
}

export const RENDERER_IDS = ['react-flow', 'canvas'] as const;
export type RendererId = (typeof RENDERER_IDS)[number];

export interface GraphRendererDefinition {
  readonly id: RendererId;
  /** i18n key of the toggle label. */
  readonly labelKey: `renderer.${RendererId}`;
  /** Above this many nodes the renderer is not offered (it would freeze the page). */
  readonly maxNodes: number;
  readonly Component: ComponentType<GraphRendererProps>;
}

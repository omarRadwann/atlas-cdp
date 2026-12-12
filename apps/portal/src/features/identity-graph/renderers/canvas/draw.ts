/**
 * WHAT   Draws one frame of the graph on a 2D canvas: viewport culling, batched paths and
 *        level-of-detail labels.
 * WHY    5,000 DOM nodes (plus SVG edges) is too much for the browser to lay out and paint
 *        smoothly. A canvas has no per-node cost except our own drawing code, so we make
 *        that code cheap: skip what is off screen, and draw many shapes per call.
 * TOPIC  Canvas 2D performance: culling, batching (one path + one fill per colour), level
 *        of detail (LOD), device pixel ratio.
 * HOW    `planFrame` is pure: it decides WHAT to draw (visible nodes, visible links, which
 *        nodes get labels) from the camera and positions. `drawGraph` then draws the plan:
 *        - links: one path per style (sure / weak), one `stroke()` each;
 *        - nodes: grouped by type, one path and one `fill()` per type;
 *        - zoomed out, nodes are tiny squares (fillRect is the cheapest call); zoomed in,
 *          each type gets its own shape (colour is not the only cue);
 *        - labels only when zoomed in, capped at MAX_LABELS; selected and hovered nodes
 *          always get one.
 * TRADE-OFF  A canvas loses the DOM's free accessibility, text selection and CSS. We add a
 *        keyboard model and a live region by hand (see CanvasRenderer.tsx).
 * SAY IT "Cull what is off screen, batch by style, and only draw detail when it is readable."
 * SEE    apps/portal/src/features/identity-graph/renderers/canvas/camera.ts, learn/performance/canvas-vs-svg-vs-dom
 */
import type { IdentityNodeType } from '@atlas/domain/identity-graph';
import { NODE_STYLE, WEAK_LINK, type NodeShape } from '../../model/node-style.ts';
import type { RenderGraph } from '../../model/render-graph.ts';
import { inRect, visibleWorldRect, type Camera } from './camera.ts';

/** Node radius in world units (the 'dots' layout spacing is built around it). */
export const NODE_RADIUS = 5;
/** Zoom level from which shapes replace plain squares. */
export const SHAPE_ZOOM = 0.9;
/** Zoom level from which ordinary nodes get labels. */
export const LABEL_ZOOM = 1.8;
/** Most labels drawn in one frame (text is the slowest thing to draw). */
export const MAX_LABELS = 150;

export interface DrawTheme {
  readonly background: string;
  readonly link: string;
  readonly label: string;
  readonly labelHalo: string;
  readonly selection: string;
}

export interface FramePlan {
  readonly nodes: number[];
  readonly links: number[];
  readonly labels: number[];
  readonly detail: 'dots' | 'shapes';
}

export interface FrameInput {
  readonly graph: RenderGraph;
  readonly positions: Float32Array;
  readonly camera: Camera;
  /** Canvas size in CSS pixels. */
  readonly width: number;
  readonly height: number;
  readonly selected: number | null;
  readonly hovered: number | null;
}

/**
 * Decides what is visible and how detailed to draw it. Pure: no canvas needed.
 * @example const plan = planFrame({ graph, positions, camera, width, height, selected: null, hovered: null });
 */
export function planFrame(input: FrameInput): FramePlan {
  const { graph, positions, camera } = input;
  // Grow the view by a node radius so half-visible nodes at the edges are still drawn.
  const view = visibleWorldRect(camera, input.width, input.height, NODE_RADIUS * camera.k + 2);
  const visible = new Uint8Array(graph.nodes.length);
  const nodes: number[] = [];
  for (let i = 0; i < graph.nodes.length; i++) {
    if (inRect(view, positions[i * 2] ?? 0, positions[i * 2 + 1] ?? 0)) {
      visible[i] = 1;
      nodes.push(i);
    }
  }
  const links: number[] = [];
  graph.links.forEach((link, i) => {
    // Cheap test: draw a link when either end is visible. (A link crossing the screen with
    // both ends outside is skipped; rare, and invisible enough at that zoom.)
    if (visible[link.source] === 1 || visible[link.target] === 1) links.push(i);
  });
  const labels: number[] = [];
  if (camera.k >= LABEL_ZOOM) {
    for (const i of nodes) {
      if (labels.length >= MAX_LABELS) break;
      labels.push(i);
    }
  }
  for (const special of [input.selected, input.hovered]) {
    if (special !== null && visible[special] === 1 && !labels.includes(special)) labels.push(special);
  }
  return { nodes, links, labels, detail: camera.k >= SHAPE_ZOOM ? 'shapes' : 'dots' };
}

/** Adds one node shape to the current path, centred on (x, y) with radius r (screen pixels). */
function traceShape(ctx: CanvasRenderingContext2D, shape: NodeShape, x: number, y: number, r: number): void {
  switch (shape) {
    case 'circle':
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
      return;
    case 'square':
      ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
      return;
    case 'diamond':
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      return;
    case 'triangle':
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y + r * 0.8);
      ctx.lineTo(x - r, y + r * 0.8);
      ctx.closePath();
      return;
    case 'hexagon':
      for (let k = 0; k < 6; k++) {
        const angle = (Math.PI / 3) * k;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      return;
    case 'pill':
      ctx.roundRect(x - r, y - r * 0.6, r * 2, r * 1.2, r * 0.6);
      return;
  }
}

/**
 * Draws a planned frame. The context must already be scaled for the device pixel ratio.
 * @example drawGraph(ctx, input, planFrame(input), theme);
 */
export function drawGraph(ctx: CanvasRenderingContext2D, input: FrameInput, plan: FramePlan, theme: DrawTheme): void {
  const { graph, positions, camera } = input;
  const sx = (i: number) => (positions[i * 2] ?? 0) * camera.k + camera.x;
  const sy = (i: number) => (positions[i * 2 + 1] ?? 0) * camera.k + camera.y;

  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, input.width, input.height);

  // Links: two batches (sure and weak), one stroke each.
  ctx.strokeStyle = theme.link;
  ctx.lineWidth = Math.max(0.5, Math.min(2, camera.k));
  for (const weak of [false, true]) {
    ctx.beginPath();
    for (const i of plan.links) {
      const link = graph.links[i];
      if (!link || link.confidence < WEAK_LINK !== weak) continue;
      ctx.moveTo(sx(link.source), sy(link.source));
      ctx.lineTo(sx(link.target), sy(link.target));
    }
    ctx.globalAlpha = weak ? 0.35 : 0.6;
    ctx.setLineDash(weak && camera.k >= SHAPE_ZOOM ? [4, 3] : []);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Nodes: grouped by type, one fill per type.
  const radius = Math.max(1.5, NODE_RADIUS * camera.k);
  const byType = new Map<IdentityNodeType, number[]>();
  for (const i of plan.nodes) {
    const type = graph.nodes[i]?.type;
    if (!type) continue;
    const list = byType.get(type);
    if (list) list.push(i);
    else byType.set(type, [i]);
  }
  for (const [type, indexes] of byType) {
    const style = NODE_STYLE[type];
    ctx.fillStyle = style.color;
    if (plan.detail === 'dots') {
      // WHY fillRect: at this zoom a node is 1-4 pixels; shapes would look the same and cost more.
      const size = Math.max(1.5, radius * 1.6);
      for (const i of indexes) ctx.fillRect(sx(i) - size / 2, sy(i) - size / 2, size, size);
    } else {
      ctx.beginPath();
      for (const i of indexes) traceShape(ctx, style.shape, sx(i), sy(i), radius);
      ctx.fill();
    }
  }

  // Selection and hover rings.
  for (const [index, width] of [
    [input.hovered, 1.5],
    [input.selected, 3],
  ] as const) {
    if (index === null || !plan.nodes.includes(index)) continue;
    ctx.beginPath();
    ctx.arc(sx(index), sy(index), radius + 4, 0, Math.PI * 2);
    ctx.strokeStyle = theme.selection;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // Labels last, with a halo so they stay readable over lines.
  if (plan.labels.length > 0) {
    ctx.font = '12px Inter, "Segoe UI", "Noto Sans Arabic", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = theme.labelHalo;
    ctx.fillStyle = theme.label;
    for (const i of plan.labels) {
      const text = graph.nodes[i]?.label ?? '';
      const x = sx(i) + radius + 4;
      const y = sy(i);
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    }
  }
}

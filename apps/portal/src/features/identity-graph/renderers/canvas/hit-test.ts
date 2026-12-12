/**
 * WHAT   Hit testing for the canvas: "which node is under the mouse?", answered with a quadtree.
 * WHY    A canvas is one bitmap; it cannot tell you what was clicked. Checking all 5,000
 *        nodes on every mouse move is O(n) per event; a quadtree answers in about O(log n).
 * TOPIC  Spatial indexes (quadtree); d3-quadtree; rebuilding an index only when data changes.
 * HOW    `buildNodeIndex` puts every node INDEX into a d3 quadtree, reading x and y from the
 *        positions array. `hitTest` asks the tree for the nearest node within a radius
 *        (in world units, so the caller divides the pixel radius by the zoom).
 *        The renderer rebuilds the tree only when a new positions array arrives.
 * TRADE-OFF  Building the tree costs O(n log n) per layout update. The alternative (draw
 *        each node in a unique colour to a hidden canvas and read the pixel) is O(1) per
 *        query but doubles the drawing work.
 * SAY IT "A quadtree turns 'what is under the cursor' from a scan of every node into a short tree walk."
 * SEE    apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx
 */
import { quadtree, type Quadtree } from 'd3-quadtree';

export type NodeIndex = Quadtree<number>;

/**
 * Builds a quadtree of node indexes from interleaved positions.
 * @example const tree = buildNodeIndex(positions, nodes.length);
 */
export function buildNodeIndex(positions: Float32Array, count: number): NodeIndex {
  const indexes = Array.from({ length: count }, (_, i) => i);
  return quadtree<number>()
    .x((i) => positions[i * 2] ?? 0)
    .y((i) => positions[i * 2 + 1] ?? 0)
    .addAll(indexes);
}

/**
 * The index of the nearest node within `radius` world units of (x, y), or null.
 * @example const hit = hitTest(tree, world.x, world.y, 8 / camera.k);
 */
export function hitTest(tree: NodeIndex, x: number, y: number, radius: number): number | null {
  return tree.find(x, y, radius) ?? null;
}

/**
 * WHAT   A `LayoutStrategy` backed by dagre, and the list of strategies the toolbar offers.
 * WHY    "Tidy up" should give a clean left-to-right layout with few crossing edges. dagre is a
 *        proven layered-graph layout library; our own `layeredLayout` is the simple fallback.
 * TOPIC  Strategy pattern; Adapter (wrap a library behind our interface); React Flow layout.
 * HOW    Build a dagre graph with each node's real measured size, run `dagre.layout`, and read
 *        back the positions. PITFALL: dagre returns the CENTRE of each node, React Flow wants
 *        the TOP-LEFT corner, so we subtract half the width and height.
 *        Both strategies implement the same interface, so the store calls `strategy.layout()`
 *        without knowing which one it is (Liskov substitution).
 * TRADE-OFF  dagre adds about 60 kB to the pipelines chunk. It only loads with this feature.
 *        A web worker would keep very large layouts off the main thread; at tens of nodes it is instant.
 * SAY IT "The canvas depends on a LayoutStrategy interface; dagre is one adapter behind it."
 * SEE    packages/domain/src/pipelines/layout.ts, learn/react-flow/auto-layout
 */
import dagre from '@dagrejs/dagre';
import { layeredLayout, type LayoutStrategy } from '@atlas/domain/pipelines';
import type { XYPosition } from '@atlas/domain/pipelines';

/**
 * dagre's layered layout behind our `LayoutStrategy` interface.
 * @example
 * const positions = dagreLayout.layout(nodes, edges, { direction: 'LR', nodeGap: 40, rankGap: 100 });
 */
export const dagreLayout: LayoutStrategy = {
  id: 'dagre',
  layout(nodes, edges, options) {
    const graph = new dagre.graphlib.Graph<object, { width: number; height: number; x?: number; y?: number }, object>();
    graph.setGraph({ rankdir: options.direction, nodesep: options.nodeGap, ranksep: options.rankGap });
    graph.setDefaultEdgeLabel(() => ({}));
    for (const node of nodes) graph.setNode(node.id, { width: node.width, height: node.height });
    for (const edge of edges) graph.setEdge(edge.source, edge.target);
    dagre.layout(graph);

    const positions = new Map<string, XYPosition>();
    for (const node of nodes) {
      const placed = graph.node(node.id);
      positions.set(node.id, { x: (placed.x ?? 0) - node.width / 2, y: (placed.y ?? 0) - node.height / 2 });
    }
    return positions;
  },
};

/** Strategies offered in the toolbar. Add one here and it appears in the menu. */
export const LAYOUT_STRATEGIES: readonly LayoutStrategy[] = [dagreLayout, layeredLayout];

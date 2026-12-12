/**
 * WHAT   The layered ("tree") layout, computed by dagre: the root on the start side, each
 *        hop one column further.
 * WHY    Reading left to right (or right to left in Arabic) "person -> identifiers -> other
 *        people" is the clearest view when the graph is close to a tree.
 * TOPIC  Strategy pattern; the Sugiyama layered layout (dagre); RTL-aware layout direction.
 * HOW    Dagre needs a directed graph, but identity links have no direction. We point every
 *        link from the node nearer the root to the one further away (BFS depth), so all
 *        arrows go "outward". Dagre then ranks, orders (to reduce crossings) and positions
 *        nodes. `rankdir` is LR, or RL when the page is right-to-left.
 * TRADE-OFF  Dagre is stable and tidy but slow on dense graphs and ignores confidence.
 *        We only use it for the small neighbourhood view.
 * SAY IT "Dagre layers the graph by distance; we flip rankdir for right-to-left languages."
 * SEE    apps/portal/src/features/identity-graph/layout/layers.ts, learn/react-flow/auto-layout
 */
import dagre from '@dagrejs/dagre';
import { bfsLayers } from './layers.ts';
import { SPACING, type LayoutInput, type LayoutStrategy } from './types.ts';

interface DagreNodeLabel {
  width: number;
  height: number;
  x?: number;
  y?: number;
}

/**
 * Dagre layered layout strategy.
 * @example const positions = dagreLayout.layout(input);
 */
export const dagreLayout: LayoutStrategy = {
  id: 'dagre',
  labelKey: 'layout.dagre',
  layout(input: LayoutInput): Float32Array {
    const positions = new Float32Array(input.nodeCount * 2);
    if (input.nodeCount === 0) return positions;
    const space = SPACING[input.spacing];
    const { depth } = bfsLayers(input);

    const graph = new dagre.graphlib.Graph<
      { rankdir: string; nodesep: number; ranksep: number },
      DagreNodeLabel,
      object
    >();
    graph.setGraph({ rankdir: input.direction === 'rtl' ? 'RL' : 'LR', nodesep: 16, ranksep: space.rankGap });
    graph.setDefaultEdgeLabel(() => ({}));
    for (let i = 0; i < input.nodeCount; i++) {
      graph.setNode(String(i), { width: space.nodeWidth, height: space.nodeHeight });
    }
    for (const link of input.links) {
      const a = depth[link.source] ?? 0;
      const b = depth[link.target] ?? 0;
      // Point outward from the root so the layers follow BFS depth.
      if (a <= b) graph.setEdge(String(link.source), String(link.target));
      else graph.setEdge(String(link.target), String(link.source));
    }
    dagre.layout(graph);
    for (let i = 0; i < input.nodeCount; i++) {
      const label = graph.node(String(i));
      positions[i * 2] = label.x ?? 0;
      positions[i * 2 + 1] = label.y ?? 0;
    }
    return positions;
  },
};

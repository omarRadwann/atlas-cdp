/**
 * WHAT   The radial layout: the root person in the middle, then one ring per hop.
 * WHY    "How far is this identifier from the customer?" is the main question in an identity
 *        graph. Rings answer it at a glance: ring 1 = their own identifiers, ring 2 = people
 *        who share one of them, and so on.
 * TOPIC  Strategy pattern (one of three layouts); BFS layers; polar coordinates.
 * HOW    Get BFS layers from the root. Put each layer on a circle of radius depth x ring gap.
 *        Nodes are placed in BFS order, and BFS visits siblings together, so a node's
 *        children sit next to each other on the next ring (fewer crossing lines).
 *        In right-to-left languages the angles run the other way, so "first" is on the right.
 * TRADE-OFF  Deterministic and easy to read, but outer rings get crowded on large graphs
 *        and edges between nodes on the same ring can cross the centre.
 * SAY IT "Radial layout is BFS depth drawn as rings; good for 'how far from the root'."
 * SEE    apps/portal/src/features/identity-graph/layout/layers.ts
 */
import { bfsLayers } from './layers.ts';
import { SPACING, type LayoutInput, type LayoutStrategy } from './types.ts';

/**
 * Radial layout strategy.
 * @example const positions = radialLayout.layout(input);
 */
export const radialLayout: LayoutStrategy = {
  id: 'radial',
  labelKey: 'layout.radial',
  layout(input: LayoutInput): Float32Array {
    const positions = new Float32Array(input.nodeCount * 2);
    if (input.nodeCount === 0) return positions;
    const { depth, order, maxDepth } = bfsLayers(input);
    const gap = SPACING[input.spacing].ring;

    const byRing = new Map<number, number[]>();
    for (const node of order) {
      const ring = depth[node] ?? maxDepth + 1;
      const list = byRing.get(ring);
      if (list) list.push(node);
      else byRing.set(ring, [node]);
    }
    const sign = input.direction === 'rtl' ? -1 : 1;
    for (const [ring, nodes] of byRing) {
      const radius = ring * gap;
      nodes.forEach((node, k) => {
        // Start at the top (-90 degrees) and go clockwise (counter-clockwise in RTL).
        const angle = -Math.PI / 2 + sign * ((2 * Math.PI * k) / nodes.length);
        positions[node * 2] = ring === 0 ? 0 : Math.cos(angle) * radius;
        positions[node * 2 + 1] = ring === 0 ? 0 : Math.sin(angle) * radius;
      });
    }
    return positions;
  },
};

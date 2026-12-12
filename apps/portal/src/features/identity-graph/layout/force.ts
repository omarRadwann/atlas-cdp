/**
 * WHAT   The force-directed layout: d3-force set up for identity graphs, as a reusable
 *        simulation factory and as a synchronous `LayoutStrategy`.
 * WHY    A force layout needs no rules: linked nodes pull together, all nodes push apart,
 *        and clusters (one person and their identifiers) appear on their own.
 * TOPIC  d3-force (velocity Verlet simulation); Barnes-Hut approximation; Strategy pattern;
 *        sharing one module between the main thread and a Web Worker.
 * HOW    - `createForceSimulation` builds the simulation: a link force (stronger for surer
 *          links), many-body repulsion (Barnes-Hut, O(n log n)), a collide force so nodes do
 *          not overlap, and weak x/y forces that keep loose islands on screen.
 *        - It is created STOPPED. The caller decides how to run it: the strategy below
 *          runs 300 ticks at once (small graphs), the worker runs a few ticks per message.
 *        - `previous` positions seed the simulation, so an expand does not reshuffle the screen.
 * TRADE-OFF  Force layouts are not stable (small changes can move many nodes) and cost
 *        O(n log n) per tick. Dagre is stable and readable for trees but ugly for dense graphs.
 * SAY IT "Force layout is a physics simulation; we run it off the main thread when the graph is big."
 * SEE    apps/portal/src/features/identity-graph/worker/layout-engine.ts, learn/performance/web-workers
 */
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationNodeDatum,
} from 'd3-force';
import { SPACING, type LayoutInput, type LayoutLink, type LayoutSpacing, type LayoutStrategy } from './types.ts';

export interface ForceNode extends SimulationNodeDatum {
  readonly index: number;
}

interface ForceLinkDatum {
  source: number | ForceNode;
  target: number | ForceNode;
  readonly confidence: number;
}

export interface ForceSetup {
  readonly nodeCount: number;
  readonly links: readonly LayoutLink[];
  readonly spacing: LayoutSpacing;
  /** Starting position for node i; null = let d3 place it (phyllotaxis spiral). */
  readonly initial?: (index: number) => { x: number; y: number } | null;
}

/**
 * Creates a STOPPED d3-force simulation for the graph.
 * @example
 * const sim = createForceSimulation({ nodeCount: 3, links, spacing: 'dots' });
 * sim.tick(100);
 */
export function createForceSimulation(setup: ForceSetup): Simulation<ForceNode, undefined> {
  const space = SPACING[setup.spacing];
  const nodes: ForceNode[] = Array.from({ length: setup.nodeCount }, (_, index) => {
    const start = setup.initial?.(index) ?? null;
    return start ? { index, x: start.x, y: start.y } : { index };
  });
  const links: ForceLinkDatum[] = setup.links.map((link) => ({ ...link }));

  return (
    forceSimulation<ForceNode>(nodes)
      .force(
        'link',
        forceLink<ForceNode, ForceLinkDatum>(links)
          // WHY by index: our links already hold node indexes; no id lookup is needed.
          .id((node) => node.index)
          .distance(space.link)
          .strength((link) => 0.2 + link.confidence * 0.6),
      )
      .force(
        'charge',
        forceManyBody<ForceNode>()
          .strength(setup.spacing === 'cards' ? -900 : -40)
          .distanceMax(space.link * 12),
      )
      .force('collide', forceCollide<ForceNode>(space.collide))
      // Weak pull to the centre keeps disconnected islands from drifting away.
      .force('x', forceX<ForceNode>(0).strength(0.04))
      .force('y', forceY<ForceNode>(0).strength(0.04))
      // PITFALL: forceSimulation starts a timer immediately; stop it so WE control the ticks.
      .stop()
  );
}

/**
 * Copies simulation node positions into a typed array [x0, y0, x1, y1, ...].
 * @example const positions = readPositions(sim.nodes(), new Float32Array(n * 2));
 */
export function readPositions(nodes: readonly ForceNode[], into: Float32Array): Float32Array {
  for (const node of nodes) {
    into[node.index * 2] = node.x ?? 0;
    into[node.index * 2 + 1] = node.y ?? 0;
  }
  return into;
}

/**
 * Starting positions: the old position if the node had one, else next to a neighbour that
 * had one (a newly expanded node appears beside the node you expanded, not at the centre).
 */
function seedNearNeighbours(
  input: LayoutInput,
  previous: (index: number) => { x: number; y: number } | null,
): (index: number) => { x: number; y: number } | null {
  const neighbour = new Map<number, number>();
  for (const link of input.links) {
    if (!neighbour.has(link.source)) neighbour.set(link.source, link.target);
    if (!neighbour.has(link.target)) neighbour.set(link.target, link.source);
  }
  return (index) => {
    const own = previous(index);
    if (own) return own;
    const other = neighbour.get(index);
    const near = other === undefined ? null : previous(other);
    if (!near) return null;
    // A small, index-based offset: deterministic (tests) and different for each sibling.
    const angle = index * 2.399963; // golden angle in radians
    return { x: near.x + Math.cos(angle) * 40, y: near.y + Math.sin(angle) * 40 };
  };
}

/** Ticks for a synchronous layout: enough for alpha to cool down with the default decay. */
const SYNC_TICKS = 300;

/**
 * Force layout as a synchronous strategy (for small graphs on the main thread).
 * @example const positions = forceLayout.layout(input);
 */
export const forceLayout: LayoutStrategy = {
  id: 'force',
  labelKey: 'layout.force',
  layout(input: LayoutInput): Float32Array {
    const simulation = createForceSimulation({
      nodeCount: input.nodeCount,
      links: input.links,
      spacing: input.spacing,
      ...(input.previous ? { initial: seedNearNeighbours(input, input.previous) } : {}),
    });
    simulation.tick(SYNC_TICKS);
    return readPositions(simulation.nodes(), new Float32Array(input.nodeCount * 2));
  },
};

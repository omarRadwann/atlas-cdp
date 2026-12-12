/**
 * WHAT   BFS layers of a layout input: how many hops each node is from the root, and its BFS parent.
 * WHY    Radial and dagre layouts both arrange nodes by distance from the person you opened.
 * TOPIC  Breadth-first search reuse (the same domain function the server uses).
 * HOW    Builds an undirected index adjacency, runs `expandNeighbourhood` from the root with
 *        no depth limit, and records the first node that reached each node (its parent).
 *        Nodes the root cannot reach get depth = maxDepth + 1 (an outer ring).
 * TRADE-OFF  Recomputing layers per layout call costs O(n + e); caching would add state for
 *        a graph that is small anyway.
 * SAY IT "Radial and tree layouts are BFS layers drawn as rings or columns."
 * SEE    packages/domain/src/identity-graph/graph-ops.ts
 */
import { expandNeighbourhood } from '@atlas/domain/identity-graph';
import type { LayoutInput } from './types.ts';

export interface Layers {
  /** Depth per node index. */
  readonly depth: Int32Array;
  /** BFS parent per node index, -1 for the root and unreachable nodes. */
  readonly parent: Int32Array;
  readonly maxDepth: number;
  /** Node indexes in BFS order (unreachable nodes last). */
  readonly order: readonly number[];
}

/**
 * Computes BFS layers from `input.rootIndex`.
 * @example const { depth, order } = bfsLayers(input);
 */
export function bfsLayers(input: LayoutInput): Layers {
  const adjacency: number[][] = Array.from({ length: input.nodeCount }, () => []);
  for (const link of input.links) {
    adjacency[link.source]?.push(link.target);
    adjacency[link.target]?.push(link.source);
  }
  const parent = new Int32Array(input.nodeCount).fill(-1);
  const neighbours = (node: number) => {
    const list = adjacency[node] ?? [];
    // WHY record here: the first time BFS sees a node, the node it came from is its parent.
    for (const next of list) if (parent[next] === -1 && next !== input.rootIndex) parent[next] = node;
    return list;
  };
  const root = Math.min(Math.max(input.rootIndex, 0), Math.max(input.nodeCount - 1, 0));
  const { depthOf } =
    input.nodeCount > 0
      ? expandNeighbourhood(root, neighbours, { depth: Number.MAX_SAFE_INTEGER })
      : { depthOf: new Map<number, number>() };

  let maxDepth = 0;
  for (const d of depthOf.values()) maxDepth = Math.max(maxDepth, d);
  const depth = new Int32Array(input.nodeCount).fill(maxDepth + 1);
  for (const [node, d] of depthOf) depth[node] = d;
  const order = [...depthOf.keys()];
  for (let i = 0; i < input.nodeCount; i++) if (!depthOf.has(i)) order.push(i);
  return { depth, parent, maxDepth, order };
}

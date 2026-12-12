/**
 * WHAT   The `LayoutStrategy` interface and a pure "layered" strategy that places nodes in columns.
 * WHY    "Tidy up" must arrange a messy canvas. There are several ways to lay out a graph (dagre,
 *        force-directed, a simple layered one). The canvas should not care which one runs.
 * TOPIC  Strategy pattern; Liskov substitution; longest-path layering.
 * HOW    A strategy gets node sizes and edges and returns a top-left position per node id.
 *        `layeredLayout`: a node's column = the longest path from any source to it (so every
 *        edge points to a later column). Inside a column, nodes are stacked and centred.
 *        The portal adds a dagre strategy behind the same interface; the toolbar picks one.
 * TRADE-OFF  The layered strategy does not reorder nodes to reduce edge crossings; dagre does,
 *        at the cost of a library in the bundle. Pure code here is easy to unit test.
 * SAY IT "Layout is a strategy behind one interface, so dagre and our own algorithm are swappable."
 * SEE    apps/portal/src/features/pipelines/layout/dagre-strategy.ts, learn/patterns/strategy
 */
import { buildAdjacency, topologicalSort } from '../graph/graph.ts';
import type { XYPosition } from './pipeline.ts';

export interface LayoutNodeInput {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

export interface LayoutEdgeInput {
  readonly source: string;
  readonly target: string;
}

export interface LayoutOptions {
  /** LR = left to right (columns), TB = top to bottom (rows). */
  readonly direction: 'LR' | 'TB';
  /** Space between nodes in the same rank. */
  readonly nodeGap: number;
  /** Space between ranks. */
  readonly rankGap: number;
}

/** Any layout algorithm. Every implementation must be usable wherever this type is expected. */
export interface LayoutStrategy {
  /** Stable id, used in the toolbar ('dagre', 'layered'). */
  readonly id: string;
  layout(
    nodes: readonly LayoutNodeInput[],
    edges: readonly LayoutEdgeInput[],
    options: LayoutOptions,
  ): Map<string, XYPosition>;
}

export const DEFAULT_LAYOUT_OPTIONS: LayoutOptions = { direction: 'LR', nodeGap: 40, rankGap: 100 };

/**
 * Longest-path layering. Works on graphs with cycles too: nodes on a cycle go in the last rank.
 * @example
 * const positions = layeredLayout.layout(nodes, edges, DEFAULT_LAYOUT_OPTIONS);
 */
export const layeredLayout: LayoutStrategy = {
  id: 'layered',
  layout(nodes, edges, options) {
    const ids = nodes.map((n) => n.id);
    const known = new Set(ids);
    const usable = edges.filter((e) => known.has(e.source) && known.has(e.target));
    const order = topologicalSort(buildAdjacency(ids, usable));
    const sorted = order.ok ? order.value : [...ids];

    // rank(node) = 1 + max rank of its parents (longest path from a source).
    const rank = new Map<string, number>();
    for (const id of sorted) {
      const parents = usable.filter((e) => e.target === id).map((e) => rank.get(e.source) ?? -1);
      rank.set(id, parents.length === 0 ? 0 : Math.max(...parents) + 1);
    }
    if (!order.ok) {
      // PITFALL: Kahn's algorithm leaves cycle nodes out; put them after everything else.
      const last = Math.max(0, ...rank.values()) + 1;
      for (const id of order.error.remaining) rank.set(id, last);
    }

    const byRank = new Map<number, LayoutNodeInput[]>();
    for (const node of nodes) {
      const r = rank.get(node.id) ?? 0;
      byRank.set(r, [...(byRank.get(r) ?? []), node]);
    }

    const horizontal = options.direction === 'LR';
    // Size of a rank along the flow direction: its widest (LR) or tallest (TB) node.
    const rankDepth = (list: readonly LayoutNodeInput[]) =>
      Math.max(0, ...list.map((n) => (horizontal ? n.width : n.height)));
    const span = (list: readonly LayoutNodeInput[]) =>
      list.reduce((total, n) => total + (horizontal ? n.height : n.width), 0) +
      options.nodeGap * Math.max(0, list.length - 1);
    const tallest = Math.max(0, ...[...byRank.values()].map(span));

    const positions = new Map<string, XYPosition>();
    let along = 0;
    for (const r of [...byRank.keys()].sort((a, b) => a - b)) {
      const list = byRank.get(r) ?? [];
      // Centre each rank across the flow, so short ranks line up with the middle of tall ones.
      let across = (tallest - span(list)) / 2;
      for (const node of list) {
        positions.set(node.id, horizontal ? { x: along, y: across } : { x: across, y: along });
        across += (horizontal ? node.height : node.width) + options.nodeGap;
      }
      along += rankDepth(list) + options.rankGap;
    }
    return positions;
  },
};

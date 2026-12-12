/**
 * WHAT   `useLayoutPositions`: runs the chosen layout strategy for a small graph and keeps
 *        old nodes where they were when the graph grows.
 * WHY    After "expand", a fresh force layout would move every node and the user would lose
 *        their place ("mental map"). Seeding the layout with the previous positions keeps it.
 * TOPIC  Deriving state from the previous render (the React-documented pattern: setState
 *        during render when an input changed); Strategy pattern at the call site.
 * HOW    The hook remembers the last inputs and result in state. When the graph, layout,
 *        root or direction changes, it computes new positions (seeded with the old ones
 *        by node id), stores them with setState, and returns them in the same render.
 * TRADE-OFF  The layout runs on the main thread during render. That is fine for a few
 *        hundred nodes (the explorer caps the graph); the big sample uses a worker instead.
 *        useMemo cannot do this: it cannot see its own previous result.
 * SAY IT "To keep the mental map, a new layout starts from the old positions."
 * SEE    apps/portal/src/features/identity-graph/layout/registry.ts, learn/state/derived-state
 */
import { useState } from 'react';
import { LAYOUTS } from '../layout/registry.ts';
import type { LayoutId, LayoutSpacing } from '../layout/types.ts';
import type { RenderGraph } from '../model/render-graph.ts';

interface Memory {
  readonly graph: RenderGraph;
  readonly layoutId: LayoutId;
  readonly rootId: string | null;
  readonly direction: 'ltr' | 'rtl';
  readonly spacing: LayoutSpacing;
  readonly positions: Float32Array;
}

/**
 * Positions for `graph` with the chosen layout.
 * @example const positions = useLayoutPositions(renderGraph, 'force', rootId, 'ltr', 'cards');
 */
export function useLayoutPositions(
  graph: RenderGraph,
  layoutId: LayoutId,
  rootId: string | null,
  direction: 'ltr' | 'rtl',
  spacing: LayoutSpacing = 'cards',
): Float32Array {
  const [memory, setMemory] = useState<Memory | null>(null);
  if (
    memory?.graph === graph &&
    memory.layoutId === layoutId &&
    memory.rootId === rootId &&
    memory.direction === direction &&
    memory.spacing === spacing
  ) {
    return memory.positions;
  }

  const old = memory;
  // Re-use old positions only for the same layout (a radial position means nothing to force).
  const previous =
    old?.layoutId === layoutId && old.spacing === spacing
      ? (index: number) => {
          const node = graph.nodes[index];
          const oldIndex = node ? old.graph.indexOf.get(node.id) : undefined;
          if (oldIndex === undefined) return null;
          const x = old.positions[oldIndex * 2];
          const y = old.positions[oldIndex * 2 + 1];
          return x === undefined || y === undefined ? null : { x, y };
        }
      : undefined;
  const positions = LAYOUTS[layoutId].layout({
    nodeCount: graph.nodes.length,
    links: graph.links,
    rootIndex: rootId === null ? 0 : (graph.indexOf.get(rootId) ?? 0),
    direction,
    spacing,
    ...(previous ? { previous } : {}),
  });
  // Setting state during render is allowed when it is guarded by "an input changed";
  // React re-renders at once and the check above then returns the stored result.
  setMemory({ graph, layoutId, rootId, direction, spacing, positions });
  return positions;
}

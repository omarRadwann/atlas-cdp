/**
 * WHAT   `useNodeLabels`: a `{ nodeId: label }` map of the open pipeline that ignores position changes.
 * WHY    Panels show node names ("Filter has no input"). They must not re-render 60 times a
 *        second while a node is dragged, because a drag does not change any name.
 * TOPIC  Zustand `useShallow`: a selector may build a new object if its VALUES are stable.
 * HOW    The selector builds a fresh object every time, but `useShallow` compares it key by key
 *        with the previous one. Same keys and same label strings -> same result -> no render.
 * TRADE-OFF  Building the object costs O(nodes) per store update. For hundreds of nodes, a
 *        selector over a separate "labels" slice would be cheaper.
 * SAY IT "useShallow lets a selector return a new object without re-rendering, as long as its values did not change."
 * SEE    apps/portal/src/features/pipelines/store.ts
 */
import { useShallow } from 'zustand/react/shallow';
import { useEditorStore } from '../store.ts';

/**
 * Node labels by id.
 * @example const labels = useNodeLabels(); labels['n_web']; // 'Website events'
 */
export function useNodeLabels(): Readonly<Record<string, string>> {
  return useEditorStore(useShallow((s) => Object.fromEntries(s.nodes.map((n) => [n.id, n.data.label]))));
}

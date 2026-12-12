/**
 * WHAT   `useFocusNode`: selects a node, pans and zooms the canvas to it, and moves keyboard focus onto it.
 * WHY    The problems panel says "Filter has no input". One click (or Enter) must take the user
 *        to that node, whether they use a mouse, a keyboard or a screen reader.
 * TOPIC  React Flow: the instance API (`useReactFlow().fitView`); focus management for accessibility.
 * HOW    1. Select only that node in the store (the config panel opens on it).
 *        2. `fitView({ nodes: [{ id }] })` animates the viewport to the node.
 *        3. Focus the node's DOM element (React Flow renders it with `data-id` and tabIndex 0),
 *           so arrow keys move it and Delete removes it right away.
 * TRADE-OFF  Querying the DOM by `data-id` relies on React Flow's markup. It is a documented
 *        attribute, and the alternative (a ref per node) would mean passing refs through the library.
 * SAY IT "After moving the view, move the focus too, or keyboard users are left behind."
 * SEE    apps/portal/src/features/pipelines/components/ValidationPanel.tsx
 */
import { useReactFlow } from '@xyflow/react';
import { useCallback } from 'react';
import { useEditorActions } from '../store.ts';

/**
 * Returns a function that focuses a node on the canvas.
 * @example const focusNode = useFocusNode(); focusNode('n_filter');
 */
export function useFocusNode(): (nodeId: string) => void {
  const { fitView } = useReactFlow();
  const { selectOnly } = useEditorActions();
  return useCallback(
    (nodeId: string) => {
      selectOnly([nodeId]);
      void fitView({ nodes: [{ id: nodeId }], duration: 300, maxZoom: 1.2 });
      // Imported files may contain any id, so escape it before putting it in a selector.
      const safeId = typeof CSS === 'undefined' ? nodeId.replace(/["\\]/g, '\\$&') : CSS.escape(nodeId);
      const element = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${safeId}"]`);
      element?.focus({ preventScroll: true });
    },
    [fitView, selectOnly],
  );
}

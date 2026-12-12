/**
 * WHAT   `useFocusNode`: runs a "focus this node" request (`FocusRequest`) once the renderer can
 *        really do it, and `resolveFocusTarget`, the pure check behind it.
 * WHY    Both renderers used to try the request ONCE, in an effect keyed on the request only.
 *        If the node had no position yet, the request was dropped without a trace. That happens:
 *        - just after "expand": the new node is in the graph, but the layout has not given it a
 *          position yet (the positions array is still the old, shorter one);
 *        - on the sample page while the worker has not sent its first positions (empty array);
 *        - before the renderer is measured (React Flow nodes not measured, canvas size 0). Then
 *          the first automatic fit runs AFTER our move and throws it away.
 *        The user clicks a search result and nothing happens.
 * TOPIC  Effects as "retry until ready": an event kept as data (a nonce), a ref that remembers the
 *        last request handled, and a "latest callback" ref so the effect does not re-run for it.
 * HOW    - Keep the request pending. Every time the graph, the positions or `ready` change, try again.
 *        - It fires when the node exists AND has a finite position AND the renderer is ready.
 *        - A ref stores the nonce we already handled, so each request moves the camera ONCE, and
 *          later layout ticks do not pull the camera back to that node.
 * TRADE-OFF  A request for a node that never appears stays pending until a newer request replaces
 *        it. We accept that: it is cheap, and the newest request always wins. The alternative, a
 *        timeout that gives up, adds a timer and a magic number.
 * SAY IT "A focus request is an event stored as data; keep it pending until the target can be focused."
 * SEE    apps/portal/src/features/identity-graph/renderers/flow/FlowRenderer.tsx,
 *        apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx,
 *        apps/portal/src/features/identity-graph/renderers/types.ts
 */
import { useEffect, useRef } from 'react';
import type { RenderGraph } from '../model/render-graph.ts';
import type { FocusRequest } from '../renderers/types.ts';

/**
 * Returns the index of the node a request points at, or `null` if it cannot be focused yet
 * (unknown id, no position yet, or a position that is not a finite number).
 * @example resolveFocusTarget({ id: 'n2', nonce: 1 }, graph, positions); // 2, or null
 */
export function resolveFocusTarget(request: FocusRequest, graph: RenderGraph, positions: Float32Array): number | null {
  const index = graph.indexOf.get(request.id);
  if (index === undefined) return null;
  const x = positions[index * 2];
  const y = positions[index * 2 + 1];
  // PITFALL: reading past the end of a typed array gives `undefined`, not an error; and a layout
  // that has not started may hold NaN. Both mean "not ready yet", not "move the camera to 0,0".
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return index;
}

export interface UseFocusNodeOptions {
  readonly request: FocusRequest | null | undefined;
  readonly graph: RenderGraph;
  readonly positions: Float32Array;
  /** False until the renderer has measured itself (React Flow nodes, canvas size). */
  readonly ready: boolean;
  /** Moves the camera to node `index`. Called once per request. */
  readonly onFocus: (index: number) => void;
}

/**
 * Calls `onFocus(index)` once per focus request, as soon as the target node can be focused.
 * WHY the refs: `handled` makes each nonce fire once; `onFocusRef` lets the renderer pass a new
 * callback on each render without re-running the effect.
 * @example useFocusNode({ request: focusRequest, graph, positions, ready: size.width > 0, onFocus: centreOnIndex });
 */
export function useFocusNode({ request, graph, positions, ready, onFocus }: UseFocusNodeOptions): void {
  const handled = useRef<number | null>(null);
  const onFocusRef = useRef(onFocus);
  useEffect(() => {
    onFocusRef.current = onFocus;
  });

  useEffect(() => {
    if (!request || !ready || handled.current === request.nonce) return;
    const index = resolveFocusTarget(request, graph, positions);
    // Not ready yet: keep the request pending. This effect runs again when graph or positions change.
    if (index === null) return;
    handled.current = request.nonce;
    onFocusRef.current(index);
  }, [request, graph, positions, ready]);
}

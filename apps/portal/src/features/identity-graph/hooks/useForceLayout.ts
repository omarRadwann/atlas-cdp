/**
 * WHAT   `useForceLayout`: runs the force layout for a big graph in a Web Worker and streams
 *        positions into React state.
 * WHY    The 5,000-node layout must not block the main thread. The hook hides the worker
 *        (creation, messages, run ids, cleanup) behind a small return value.
 * TOPIC  Web Workers in React: create in an effect, terminate in cleanup; transferable
 *        typed arrays; ignoring stale messages with run ids; Strict Mode safety.
 * HOW    - Effect 1 (mount): create the port (worker or fallback), subscribe, and terminate on
 *          unmount. Strict Mode mounts twice in development; cleanup makes that safe.
 *        - Effect 2 (graph changed): bump the run id, reset positions to d3's starting spiral,
 *          and post `start` with the links packed into a transferable Float32Array.
 *        - Messages with an old run id are dropped (a late answer for the previous graph).
 * TRADE-OFF  One setState per positions message (about 20-60 per second while settling)
 *        re-renders the page; the components below are light, and the canvas only redraws
 *        once per animation frame anyway.
 * SAY IT "The worker owns the physics; React only receives positions, tagged with a run id."
 * SEE    apps/portal/src/features/identity-graph/worker/layout-client.ts, learn/performance/web-workers
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RenderGraph } from '../model/render-graph.ts';
import { createLayoutPort, type LayoutPort } from '../worker/layout-client.ts';
import { packLinks, type FromWorkerMessage } from '../worker/protocol.ts';

export type LayoutStatus = 'idle' | 'running' | 'done' | 'error';

export interface ForceLayoutState {
  readonly positions: Float32Array;
  readonly status: LayoutStatus;
  readonly tick: number;
  readonly alpha: number;
  readonly error: string | null;
}

/**
 * d3-force's own starting layout (a phyllotaxis spiral), so the first frame matches what
 * the worker starts from.
 * @example const start = spiralPositions(5000);
 */
export function spiralPositions(count: number): Float32Array {
  const positions = new Float32Array(count * 2);
  const angle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const radius = 10 * Math.sqrt(0.5 + i);
    positions[i * 2] = radius * Math.cos(i * angle);
    positions[i * 2 + 1] = radius * Math.sin(i * angle);
  }
  return positions;
}

const IDLE: ForceLayoutState = { positions: new Float32Array(0), status: 'idle', tick: 0, alpha: 1, error: null };

/**
 * Streams force-layout positions for `graph` from a worker.
 * @example const { positions, status, mode, reheat } = useForceLayout(renderGraph);
 */
export function useForceLayout(graph: RenderGraph) {
  const portRef = useRef<LayoutPort | null>(null);
  const runIdRef = useRef(0);
  const [mode, setMode] = useState<LayoutPort['kind'] | null>(null);
  const [state, setState] = useState<ForceLayoutState>(IDLE);

  useEffect(() => {
    const port = createLayoutPort();
    portRef.current = port;
    setMode(port.kind);
    const unsubscribe = port.subscribe((message: FromWorkerMessage) => {
      // PITFALL: without this check, a slow answer for the OLD graph would draw on the new one.
      if (message.runId !== runIdRef.current && message.runId !== -1) return;
      switch (message.type) {
        case 'positions':
          setState({
            positions: message.positions,
            status: 'running',
            tick: message.tick,
            alpha: message.alpha,
            error: null,
          });
          return;
        case 'done':
          setState((old) => ({ ...old, status: 'done', tick: message.tick }));
          return;
        case 'error':
          setState((old) => ({ ...old, status: 'error', error: message.message }));
          return;
      }
    });
    return () => {
      unsubscribe();
      port.terminate();
      portRef.current = null;
    };
  }, []);

  useEffect(() => {
    const port = portRef.current;
    if (!port) return;
    runIdRef.current += 1;
    const count = graph.nodes.length;
    // WHY setState in this effect: the positions must reset at the same moment the run starts.
    setState({
      positions: spiralPositions(count),
      status: count === 0 ? 'idle' : 'running',
      tick: 0,
      alpha: 1,
      error: null,
    });
    if (count === 0) return;
    const links = packLinks(graph.links);
    // The links buffer is transferred: zero-copy, and this thread cannot use it afterwards.
    port.post({ type: 'start', runId: runIdRef.current, nodeCount: count, links, ticksPerMessage: 3 }, [links.buffer]);
  }, [graph]);

  const reheat = useCallback(() => {
    portRef.current?.post({ type: 'reheat', runId: runIdRef.current });
    setState((old) => ({ ...old, status: 'running' }));
  }, []);

  const stop = useCallback(() => {
    portRef.current?.post({ type: 'stop', runId: runIdRef.current });
    setState((old) => ({ ...old, status: 'done' }));
  }, []);

  return { ...state, mode, reheat, stop };
}

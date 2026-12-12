/**
 * WHAT   `LayoutPort`: the page-side handle to the layout engine. It is a real Web Worker
 *        in the browser, and the same engine on the main thread when workers are missing.
 * WHY    Components should not care where the layout runs. jsdom (tests) has no Worker,
 *        and a very old browser might block module workers; the page must still work.
 * TOPIC  Adapter pattern; graceful degradation; Vite worker bundling.
 * HOW    `createLayoutPort()` tries `new Worker(new URL(...), { type: 'module' })`.
 *        If that is not possible it builds an in-thread port: the engine posts straight to
 *        the listeners and schedules steps with setTimeout(16) so the page can still paint.
 *        Both expose `post`, `subscribe`, `terminate` and `kind`.
 * TRADE-OFF  The fallback runs the physics on the main thread, so a 5,000-node layout makes
 *        the page less smooth. The FPS meter shows that honestly (`kind` is shown in the UI).
 * SAY IT "One port interface hides whether the layout runs in a worker or on the main thread."
 * SEE    apps/portal/src/features/identity-graph/hooks/useForceLayout.ts
 */
import { createLayoutEngine } from './layout-engine.ts';
import { isFromWorkerMessage, type FromWorkerMessage, type ToWorkerMessage } from './protocol.ts';

export interface LayoutPort {
  readonly kind: 'worker' | 'main-thread';
  post(message: ToWorkerMessage, transfer?: Transferable[]): void;
  subscribe(listener: (message: FromWorkerMessage) => void): () => void;
  terminate(): void;
}

function createWorkerPort(): LayoutPort | null {
  if (typeof Worker === 'undefined') return null;
  let worker: Worker;
  try {
    // Vite sees this exact pattern at build time and emits the worker as its own file.
    worker = new Worker(new URL('./force-layout.worker.ts', import.meta.url), {
      type: 'module',
      name: 'identity-force-layout',
    });
  } catch {
    return null;
  }
  const listeners = new Set<(message: FromWorkerMessage) => void>();
  worker.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (!isFromWorkerMessage(event.data)) return;
    for (const listener of listeners) listener(event.data);
  });
  worker.addEventListener('error', (event) => {
    for (const listener of listeners) listener({ type: 'error', runId: -1, message: event.message || 'Worker failed' });
  });
  return {
    kind: 'worker',
    post: (message, transfer = []) => {
      worker.postMessage(message, transfer);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    terminate: () => {
      listeners.clear();
      worker.terminate();
    },
  };
}

/**
 * The fallback: the same engine, on the main thread.
 * @example const port = createInThreadPort(); // used in tests
 */
export function createInThreadPort(): LayoutPort {
  const listeners = new Set<(message: FromWorkerMessage) => void>();
  let terminated = false;
  const engine = createLayoutEngine({
    post: (message) => {
      if (terminated) return;
      for (const listener of listeners) listener(message);
    },
    schedule: (fn) => {
      // ~1 frame between steps so the main thread can paint and handle input.
      const id = setTimeout(fn, 16);
      return () => {
        clearTimeout(id);
      };
    },
  });
  return {
    kind: 'main-thread',
    post: (message) => {
      if (!terminated) engine.handle(message);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    terminate: () => {
      terminated = true;
      listeners.clear();
      engine.dispose();
    },
  };
}

/**
 * A worker port when possible, else the main-thread fallback.
 * @example const port = createLayoutPort(); port.post({ type: 'start', ... }, [links.buffer]);
 */
export function createLayoutPort(): LayoutPort {
  return createWorkerPort() ?? createInThreadPort();
}

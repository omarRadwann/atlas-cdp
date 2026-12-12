/**
 * WHAT   The Web Worker entry point: wires the layout engine to the worker's message port.
 * WHY    Keeping this file tiny means all logic (the engine) can be unit tested without a worker.
 * TOPIC  Web Workers with Vite: `new Worker(new URL('./x.worker.ts', import.meta.url), { type: 'module' })`
 *        bundles this file and its imports (d3-force) as a separate script.
 * HOW    Messages in -> `engine.handle`; engine output -> `postMessage` with the transfer list.
 *        Steps are scheduled with `setTimeout(0)`, so a `stop` message can arrive between steps.
 * TRADE-OFF  A thin entry file plus an engine module is two files instead of one, but the
 *        engine runs in tests and as a main-thread fallback too.
 * SAY IT "The worker file is just a port adapter; the engine is plain, testable code."
 * SEE    apps/portal/src/features/identity-graph/worker/layout-client.ts
 */
import { createLayoutEngine } from './layout-engine.ts';

/** The two members of the worker global scope we use (the DOM lib types `self` as a Window). */
interface WorkerScope {
  postMessage(message: unknown, transfer: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
}

// WHY a cast: this tsconfig has DOM types, not WebWorker types, so `self` is typed as Window.
const scope = globalThis as unknown as WorkerScope;

const engine = createLayoutEngine({
  post: (message, transfer) => {
    scope.postMessage(message, transfer);
  },
  schedule: (fn) => {
    // WHY setTimeout and not a loop: yielding lets the next message (stop, reheat) be handled.
    const id = setTimeout(fn, 0);
    return () => {
      clearTimeout(id);
    };
  },
});

scope.addEventListener('message', (event) => {
  engine.handle(event.data);
});

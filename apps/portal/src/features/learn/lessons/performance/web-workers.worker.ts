/**
 * WHAT   A module web worker that counts primes off the main thread.
 * WHY    A worker has its own thread, so a long loop here cannot freeze the page.
 * TOPIC  Web Workers; `postMessage`; structured clone; typed protocol.
 * HOW    The page creates it with `new Worker(new URL('./web-workers.worker.ts', import.meta.url),
 *        { type: 'module' })`. Vite sees that exact pattern and builds this file as a worker.
 *        The worker listens for `count` requests and answers with `done` or `error`.
 * TRADE-OFF  Messages are copied (structured clone), and a worker cannot touch the DOM.
 * SEE    apps/portal/src/features/learn/lessons/performance/web-workers.lesson.tsx
 */
import { countPrimes, isWorkerRequest, type WorkerResponse } from './web-workers.work.ts';

function reply(response: WorkerResponse): void {
  self.postMessage(response);
}

self.addEventListener('message', (event: MessageEvent<unknown>) => {
  const request = event.data;
  // WHY the guard: never trust data that came through a message.
  if (!isWorkerRequest(request)) return;
  try {
    const started = performance.now();
    const count = countPrimes(request.limit);
    reply({ type: 'done', id: request.id, count, ms: performance.now() - started });
  } catch (error) {
    reply({ type: 'error', id: request.id, message: error instanceof Error ? error.message : 'Unknown error' });
  }
});

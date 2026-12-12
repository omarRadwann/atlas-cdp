/**
 * WHAT   The heavy function and the message types shared by the web-workers lesson and its worker.
 * WHY    The same pure function runs on the main thread and in the worker, so the demo compares
 *        the same work in two places. The message types keep both sides in agreement.
 * TOPIC  Typed message protocol (discriminated union); pure functions that are easy to move.
 * HOW    `countPrimes` uses trial division on purpose: it is slow enough to block the page.
 *        The messages have a `type` field; TypeScript narrows on it.
 * SEE    apps/portal/src/features/learn/lessons/performance/web-workers.worker.ts
 */

/** Count the primes up to and including `limit`, by trial division. Slow on purpose. */
export function countPrimes(limit: number): number {
  let count = 0;
  for (let n = 2; n <= limit; n += 1) {
    let isPrime = true;
    for (let d = 2; d * d <= n; d += 1) {
      if (n % d === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) count += 1;
  }
  return count;
}

/** Messages the page sends to the worker. */
export type WorkerRequest = { readonly type: 'count'; readonly id: number; readonly limit: number };

/** Messages the worker sends back. A union: `type` tells which fields exist. */
export type WorkerResponse =
  | { readonly type: 'done'; readonly id: number; readonly count: number; readonly ms: number }
  | { readonly type: 'error'; readonly id: number; readonly message: string };

/**
 * Narrow an unknown message to a WorkerRequest.
 * WHY: a message crosses a thread boundary, so TypeScript cannot trust its type. Check it.
 */
export function isWorkerRequest(value: unknown): value is WorkerRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return record.type === 'count' && typeof record.id === 'number' && typeof record.limit === 'number';
}

/** Narrow an unknown message to a WorkerResponse. */
export function isWorkerResponse(value: unknown): value is WorkerResponse {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'number') return false;
  if (record.type === 'done') return typeof record.count === 'number' && typeof record.ms === 'number';
  return record.type === 'error' && typeof record.message === 'string';
}

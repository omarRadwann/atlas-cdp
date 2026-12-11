/**
 * WHAT   `createBatcher`: collects items and hands them over in groups.
 * WHY    A WebSocket can deliver hundreds of messages per second. Setting React state once
 *        per message would render hundreds of times per second. Batching turns N messages
 *        into one update.
 * TOPIC  Real-time: batching; performance.
 * HOW    `push` adds an item. The batch is flushed when it reaches `maxSize`, or when
 *        `maxWaitMs` has passed since the first item, whichever comes first.
 *        With an animation-frame scheduler this gives "one store update per frame".
 * TRADE-OFF  Adds up to `maxWaitMs` of latency. A larger window means fewer renders but
 *        a less "live" feel.
 * SAY IT "Never set state per message; buffer and flush once per frame."
 * SEE    learn/realtime/batching, apps/portal/src/shared/realtime/realtime-client.ts
 */
import type { Cancel, Scheduler } from './scheduler.ts';

export interface BatcherOptions<T> {
  /** Called with the items of one batch, in push order. */
  readonly onFlush: (items: T[]) => void;
  readonly scheduler: Scheduler;
  /** Flush as soon as this many items are waiting. Default 500. */
  readonly maxSize?: number;
  /** Flush at most this long after the first waiting item. Default 250 ms. */
  readonly maxWaitMs?: number;
}

export interface Batcher<T> {
  push(item: T): void;
  /** Flush now (e.g. before the page hides). */
  flush(): void;
  /** Number of items waiting. */
  size(): number;
  /** Drops waiting items and cancels the timer. */
  dispose(): void;
}

/**
 * Creates a time- and size-based batcher.
 * @example
 * const batcher = createBatcher({ scheduler, onFlush: (events) => store.addMany(events) });
 * socket.onmessage = (m) => batcher.push(m);
 */
export function createBatcher<T>(options: BatcherOptions<T>): Batcher<T> {
  const maxSize = options.maxSize ?? 500;
  const maxWaitMs = options.maxWaitMs ?? 250;
  let buffer: T[] = [];
  let cancelTimer: Cancel | null = null;

  const flush = () => {
    cancelTimer?.();
    cancelTimer = null;
    if (buffer.length === 0) return;
    // WHY swap before calling: onFlush may push again; those items go to the next batch.
    const items = buffer;
    buffer = [];
    options.onFlush(items);
  };

  return {
    push(item) {
      buffer.push(item);
      if (buffer.length >= maxSize) {
        flush();
        return;
      }
      // The timer starts with the first item, so the oldest item waits at most maxWaitMs.
      cancelTimer ??= options.scheduler.schedule(flush, maxWaitMs);
    },
    flush,
    size: () => buffer.length,
    dispose() {
      cancelTimer?.();
      cancelTimer = null;
      buffer = [];
    },
  };
}

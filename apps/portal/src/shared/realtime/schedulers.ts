/**
 * WHAT   Browser schedulers for the domain batcher: timeout-based and animation-frame-based.
 * WHY    The pure `createBatcher` needs a `Scheduler`. In the browser, flushing on the next
 *        animation frame means at most one store update per painted frame.
 * TOPIC  Real-time batching; `requestAnimationFrame`; dependency injection.
 * HOW    `animationFrameScheduler` waits at least `delayMs`, then the next frame.
 *        PITFALL: browsers pause rAF in hidden tabs; the batch then flushes on return
 *        (use `visibilitychange` to decide what to do with a large backlog).
 * SEE    packages/domain/src/batching/batcher.ts, learn/realtime/batching
 * TRADE-OFF  rAF ties updates to the screen refresh rate; in hidden tabs it pauses, so data can pile up.
 * SAY IT "Flush realtime batches on the next animation frame: at most one render per painted frame."
 */
import type { Scheduler } from '@atlas/domain';

/** Runs callbacks with setTimeout. @example createBatcher({ scheduler: timeoutScheduler, onFlush }) */
export const timeoutScheduler: Scheduler = {
  schedule(callback, delayMs) {
    const id = setTimeout(callback, delayMs);
    return () => {
      clearTimeout(id);
    };
  },
};

/** Runs callbacks on the first animation frame after `delayMs`. @example createBatcher({ scheduler: animationFrameScheduler, onFlush }) */
export const animationFrameScheduler: Scheduler = {
  schedule(callback, delayMs) {
    let frame = 0;
    const timer = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        callback();
      });
    }, delayMs);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  },
};

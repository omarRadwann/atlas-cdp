/**
 * WHAT   A tiny `Scheduler` interface: "run this callback later, and let me cancel it".
 * WHY    The batcher needs time, but the domain package must not depend on the browser.
 *        The app injects a scheduler built on `setTimeout` or `requestAnimationFrame`;
 *        tests inject a manual one.
 * TOPIC  Dependency inversion; testability.
 * HOW    `schedule(callback, delayMs)` returns a cancel function.
 * TRADE-OFF  One more parameter to pass. In return the batcher has no hidden global timers.
 * SAY IT "Inject time, and code that depends on time becomes easy to test."
 * SEE    apps/portal/src/shared/realtime/schedulers.ts
 */

export type Cancel = () => void;

export interface Scheduler {
  schedule(callback: () => void, delayMs: number): Cancel;
}

/**
 * A scheduler you drive by hand in tests: nothing runs until `advance` is called.
 * @example
 * const s = createManualScheduler();
 * s.schedule(() => console.log('hi'), 100);
 * s.advance(100); // logs 'hi'
 */
export function createManualScheduler(): Scheduler & { advance(ms: number): void; now(): number } {
  let time = 0;
  let nextId = 0;
  const tasks = new Map<number, { at: number; callback: () => void }>();
  return {
    schedule(callback, delayMs) {
      const id = nextId++;
      tasks.set(id, { at: time + delayMs, callback });
      return () => {
        tasks.delete(id);
      };
    },
    advance(ms) {
      const target = time + ms;
      for (;;) {
        let dueId: number | undefined;
        let dueAt = Infinity;
        for (const [id, task] of tasks) {
          if (task.at <= target && task.at < dueAt) {
            dueAt = task.at;
            dueId = id;
          }
        }
        if (dueId === undefined) break;
        const task = tasks.get(dueId);
        tasks.delete(dueId);
        time = dueAt;
        task?.callback();
      }
      time = target;
    },
    now: () => time,
  };
}

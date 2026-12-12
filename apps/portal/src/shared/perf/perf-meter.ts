/**
 * WHAT   `createPerfMeter`: measures frames per second, long frames and React renders of
 *        widgets, so batched and naive mode (live dashboard) or DOM and canvas (identity graph)
 *        can be compared with real numbers.
 * WHY    "Batching is faster" is a claim. The meter turns it into something the reader can
 *        see: switch to naive mode at 300 events/s and watch FPS fall and renders climb.
 * TOPIC  Measuring UI performance in the browser: `requestAnimationFrame` timing,
 *        long frames (> 50 ms, the RAIL "long task" budget), render counting with effects.
 * HOW    - A rAF loop records the time between frames. Each `read()` returns frames per
 *          second and the number of frames longer than 50 ms since the last read.
 *        - Widgets call `countRender(name)` from an effect without dependencies; effects
 *          run after every commit, so this counts commits per widget.
 *        - `read()` resets the counters, so the panel shows "per interval" values.
 *        Plain mutable counters, not React state: measuring must not cause renders itself.
 * TRADE-OFF  rAF timing is coarse and the browser pauses it in hidden tabs. The React
 *        Profiler gives exact render times but its `onRender` does not run in production
 *        builds, and the hosted site is a production build.
 * SAY IT "Measure frames with rAF and count commits in effects; never measure with state that itself re-renders."
 * SEE    apps/portal/src/features/live-dashboard/components/PerfMeter.tsx, apps/portal/src/shared/perf/useFps.ts,
 *        learn/performance/profiling
 */

/** A long frame: longer than 50 ms (the browser could not paint for 3+ frames at 60 Hz). */
export const LONG_FRAME_MS = 50;

export interface PerfReading {
  /** Frames painted per second since the last read. */
  readonly fps: number;
  /** Frames longer than LONG_FRAME_MS since the last read. */
  readonly longFrames: number;
  /** Longest frame since the last read, in ms. */
  readonly worstFrameMs: number;
  /** Widget renders (commits) per second since the last read. */
  readonly rendersPerSecond: number;
  /** Renders per widget name since the last read. */
  readonly rendersByWidget: Readonly<Record<string, number>>;
  /** Length of the measured interval in ms. */
  readonly intervalMs: number;
}

export interface PerfMeter {
  countRender(widget: string): void;
  /** Starts the rAF loop; returns a stop function. Safe to call again after stop. */
  start(): () => void;
  /** Returns the values since the last read and resets the counters. */
  read(): PerfReading;
}

export interface PerfMeterDeps {
  readonly now: () => number;
  readonly requestFrame: (callback: (time: number) => void) => number;
  readonly cancelFrame: (id: number) => void;
}

const browserDeps: PerfMeterDeps = {
  now: () => performance.now(),
  requestFrame: (cb) => requestAnimationFrame(cb),
  cancelFrame: (id) => {
    cancelAnimationFrame(id);
  },
};

/**
 * Creates a meter. Inject `deps` in tests to control time and frames.
 * @example
 * const meter = createPerfMeter();
 * const stop = meter.start();
 * setInterval(() => console.log(meter.read().fps), 1000);
 */
export function createPerfMeter(deps: PerfMeterDeps = browserDeps): PerfMeter {
  let frames = 0;
  let longFrames = 0;
  let worst = 0;
  let renders = 0;
  let byWidget: Record<string, number> = {};
  let lastRead = deps.now();
  let lastFrame: number | null = null;

  return {
    countRender(widget) {
      renders += 1;
      byWidget[widget] = (byWidget[widget] ?? 0) + 1;
    },
    start() {
      let id = 0;
      let running = true;
      const loop = (time: number) => {
        if (!running) return;
        if (lastFrame !== null) {
          const delta = time - lastFrame;
          frames += 1;
          if (delta > LONG_FRAME_MS) longFrames += 1;
          if (delta > worst) worst = delta;
        }
        lastFrame = time;
        id = deps.requestFrame(loop);
      };
      id = deps.requestFrame(loop);
      return () => {
        running = false;
        lastFrame = null;
        deps.cancelFrame(id);
      };
    },
    read() {
      const now = deps.now();
      const intervalMs = Math.max(1, now - lastRead);
      const reading: PerfReading = {
        fps: Math.round((frames * 1000) / intervalMs),
        longFrames,
        worstFrameMs: Math.round(worst),
        rendersPerSecond: Math.round((renders * 1000) / intervalMs),
        rendersByWidget: byWidget,
        intervalMs,
      };
      frames = 0;
      longFrames = 0;
      worst = 0;
      renders = 0;
      byWidget = {};
      lastRead = now;
      return reading;
    },
  };
}

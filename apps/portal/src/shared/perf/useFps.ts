/**
 * WHAT   `useFps`: frames per second of the page, read once a second from the shared perf meter.
 * WHY    "The DOM version does not scale" should be something the reader SEES, not a claim.
 *        The browser calls rAF once per painted frame; when the main thread is busy
 *        (React Flow laying out 2,000 nodes), fewer frames happen and the number drops.
 * TOPIC  Measuring performance honestly; requestAnimationFrame; effect cleanup; reuse of one
 *        measuring tool (`createPerfMeter`) instead of a second hand-written loop.
 * HOW    Start a perf meter (it counts rAF callbacks), read it once a second and store the FPS
 *        in state: one render per second, not per frame. Stop both when disabled or unmounted.
 * TRADE-OFF  rAF FPS shows main-thread smoothness only; it is capped by the screen refresh
 *        rate and pauses in background tabs. The browser profiler gives the full picture.
 * SAY IT "Measure with rAF and update React once a second, never once a frame."
 * SEE    apps/portal/src/shared/perf/perf-meter.ts, apps/portal/src/features/identity-graph/components/PerfPanel.tsx,
 *        learn/performance/profiling
 */
import { useEffect, useState } from 'react';
import { createPerfMeter } from './perf-meter.ts';

/**
 * Frames per second while `enabled`, or null (off, or before the first second).
 * @example const fps = useFps(showStats);
 */
export function useFps(enabled: boolean): number | null {
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const meter = createPerfMeter();
    const stop = meter.start();
    meter.read(); // Start the first interval now, not when the meter was created.
    const timer = window.setInterval(() => {
      setFps(meter.read().fps);
    }, 1000);
    return () => {
      // PITFALL: forgetting this keeps a rAF loop running forever after the panel closes.
      window.clearInterval(timer);
      stop();
    };
  }, [enabled]);
  return enabled ? fps : null;
}

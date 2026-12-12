/**
 * WHAT   `useFps`: measures frames per second of the page with a requestAnimationFrame loop.
 * WHY    "The DOM version does not scale" should be something the reader SEES, not a claim.
 *        The browser calls rAF once per painted frame; when the main thread is busy
 *        (React Flow laying out 2,000 nodes), fewer frames happen and the number drops.
 * TOPIC  Measuring performance honestly; requestAnimationFrame; effect cleanup.
 * HOW    Count rAF callbacks; once a second, store frames / elapsed seconds in state
 *        (one render per second, not per frame). Stop the loop when disabled or unmounted.
 * TRADE-OFF  rAF FPS shows main-thread smoothness only; it is capped by the screen refresh
 *        rate and pauses in background tabs. The browser profiler gives the full picture.
 * SAY IT "Measure with rAF and update React once a second, never once a frame."
 * SEE    apps/portal/src/features/identity-graph/components/PerfPanel.tsx, learn/performance/profiling
 */
import { useEffect, useState } from 'react';

/**
 * Frames per second while `enabled`, or null before the first second has passed.
 * @example const fps = useFps(showStats);
 */
export function useFps(enabled: boolean): number | null {
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let frames = 0;
    let start = performance.now();
    let id = requestAnimationFrame(function loop(now) {
      frames += 1;
      if (now - start >= 1000) {
        setFps(Math.round((frames * 1000) / (now - start)));
        frames = 0;
        start = now;
      }
      id = requestAnimationFrame(loop);
    });
    return () => {
      // PITFALL: forgetting this keeps a loop running forever after the panel closes.
      cancelAnimationFrame(id);
    };
  }, [enabled]);
  return enabled ? fps : null;
}

/**
 * WHAT   `useFps`: frames per second of the page, read once a second from the shared perf meter,
 *        or `'hidden'` while the tab is in the background.
 * WHY    "The DOM version does not scale" should be something the reader SEES, not a claim.
 *        The browser calls rAF once per painted frame; when the main thread is busy
 *        (React Flow laying out 2,000 nodes), fewer frames happen and the number drops.
 *        But in a hidden tab the browser pauses (or heavily throttles) rAF on purpose. The meter
 *        then showed "1" or "0" while the layout ran fine in the worker: a true count, but a
 *        misleading number. So while the tab is hidden we stop measuring and say so.
 * TOPIC  Measuring performance honestly; requestAnimationFrame; the Page Visibility API read with
 *        `useSyncExternalStore`; effect cleanup; reuse of one measuring tool (`createPerfMeter`).
 * HOW    - `visible` comes from `document.visibilityState` through `useSyncExternalStore`.
 *        - While enabled AND visible: start a perf meter (it counts rAF callbacks), read it once a
 *          second and store the FPS in state: one render per second, not per frame.
 *        - Hidden: the effect's cleanup stops the meter, and the hook returns `'hidden'`.
 *          Back to visible: a NEW meter starts, so the hidden time never enters a reading.
 * TRADE-OFF  rAF FPS shows main-thread smoothness only and is capped by the screen refresh rate.
 *        The browser profiler gives the full picture.
 * SAY IT "Measure with rAF, update React once a second, and do not report FPS for a hidden tab."
 * SEE    apps/portal/src/shared/perf/perf-meter.ts, apps/portal/src/features/identity-graph/components/PerfPanel.tsx,
 *        learn/performance/profiling
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPerfMeter } from './perf-meter.ts';

/** A number (frames per second), `'hidden'` (tab in the background), or null (off, or first second). */
export type FpsValue = number | 'hidden' | null;

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}

const isVisible = () => document.visibilityState === 'visible';
// Server snapshot (no document on the server): assume visible.
const isVisibleOnServer = () => true;

/**
 * Frames per second while `enabled` and the tab is visible; `'hidden'` while the tab is hidden;
 * null when off or before the first second of measuring.
 * @example const fps = useFps(showStats); // 58, 'hidden' or null
 */
export function useFps(enabled: boolean): FpsValue {
  const [fps, setFps] = useState<number | null>(null);
  const visible = useSyncExternalStore(subscribeVisibility, isVisible, isVisibleOnServer);

  useEffect(() => {
    if (!enabled || !visible) return undefined;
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
      // Forget the old number, so "back to visible" shows a dash until a fresh second is measured.
      setFps(null);
    };
  }, [enabled, visible]);

  if (!enabled) return null;
  return visible ? fps : 'hidden';
}

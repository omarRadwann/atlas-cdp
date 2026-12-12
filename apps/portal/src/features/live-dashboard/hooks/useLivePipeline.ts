/**
 * WHAT   React hooks that run the live pipeline: `useLivePipeline` (socket -> batcher ->
 *        store), `usePageVisible` and `useHoldWhileHidden` (pause drawing in hidden tabs),
 *        and `useRenderCount` (feeds the render meter).
 * WHY    The pipeline itself is plain TypeScript (`live-pipeline.ts`). These hooks connect it
 *        to the component lifecycle: start on mount, stop on unmount, react to the tab
 *        becoming hidden, and count renders.
 * TOPIC  Effects with cleanup; the "latest ref" pattern; `flushSync`; `useSyncExternalStore`
 *        for a browser API (`document.visibilityState`).
 * HOW    - `naive` is copied into a ref, so switching modes does not unsubscribe and
 *          resubscribe (that would send `unsubscribe`/`subscribe` and trigger a new snapshot).
 *        - Naive mode passes `flushSync` as `applyNow`: React must render before the next
 *          message is handled. That makes the cost of "setState per message" visible.
 *        - While the tab is hidden the store is "held": data keeps flowing into the ring
 *          buffers, but views are not told. On return, one version bump catches up.
 * TRADE-OFF  `flushSync` is almost always wrong in app code; here it is the lesson. Without it,
 *        React 18+ automatic batching would partly hide the naive mistake.
 * SAY IT "Effects own subscriptions; refs carry the latest settings so a toggle does not resubscribe."
 * SEE    apps/portal/src/features/live-dashboard/live-pipeline.ts, apps/portal/src/shared/realtime/schedulers.ts
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { useRealtimeClient } from '@/shared/api/clients-context.ts';
import { animationFrameScheduler } from '@/shared/realtime/schedulers.ts';
import { connectLivePipeline } from '../live-pipeline.ts';
import type { LiveStore } from '../store.ts';
import type { PerfMeter } from '@/shared/perf/perf-meter.ts';

/**
 * Connects the live store to the `events` topic while the component is mounted.
 * @example useLivePipeline(store, naive);
 */
export function useLivePipeline(store: LiveStore, naive: boolean): void {
  const realtime = useRealtimeClient();
  const naiveRef = useRef(naive);
  useEffect(() => {
    naiveRef.current = naive;
  }, [naive]);

  useEffect(
    () =>
      connectLivePipeline({
        realtime,
        store,
        scheduler: animationFrameScheduler,
        isNaive: () => naiveRef.current,
        applyNow: (update) => {
          flushSync(update);
        },
      }),
    [realtime, store],
  );
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}

/**
 * True while the page is visible.
 * @example const visible = usePageVisible();
 */
export function usePageVisible(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === 'visible',
    // Server snapshot (no document on the server): assume visible.
    () => true,
  );
}

/**
 * Holds the store while the tab is hidden, and releases it (catch-up) when it is shown again.
 * WHY: browsers pause rAF in hidden tabs anyway; holding also stops React work that nobody sees.
 * @example useHoldWhileHidden(store);
 */
export function useHoldWhileHidden(store: LiveStore): void {
  const visible = usePageVisible();
  useEffect(() => {
    store.getState().setHold('hidden', !visible);
  }, [store, visible]);
}

/**
 * Counts every commit of the calling component in the render meter.
 * WHY an effect without a dependency list: it runs after every commit, and never during
 * render, so counting does not change what React renders.
 * @example useRenderCount(meter, 'kpis');
 */
export function useRenderCount(meter: PerfMeter, widget: string): void {
  useEffect(() => {
    meter.countRender(widget);
  });
}

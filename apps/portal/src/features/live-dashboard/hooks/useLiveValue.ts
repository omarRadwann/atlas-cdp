/**
 * WHAT   `useLiveValue`: reads a value derived from the live store, re-rendering only when the
 *        store's version moves, and at most once per `throttleMs`.
 * WHY    The store can change 60 times a second. A KPI tile that people read does not need
 *        more than one update per second. Throttling the subscription (not the data) keeps
 *        the numbers correct while cutting renders.
 * TOPIC  `useSyncExternalStore` with a custom subscribe; memoised snapshots; throttling.
 * HOW    - `subscribe` wraps `store.subscribe` with a leading + trailing throttle.
 *        - `getSnapshot` computes `compute(state)` once per store version and caches it, so
 *          React gets the SAME object back until the version changes.
 *          PITFALL: a getSnapshot that returns a new object or array on every call makes
 *          React re-render forever ("The result of getSnapshot should be cached").
 *        - `compute` must be stable (define it outside the component or with useCallback).
 * TRADE-OFF  Throttling delays a value by up to `throttleMs`. Naive mode passes 0 so the
 *        reader can see the cost of not throttling.
 * SAY IT "Subscribe with useSyncExternalStore, cache the snapshot per version, and throttle the notifications, not the data."
 * SEE    apps/portal/src/features/live-dashboard/store.ts, learn/react-internals/use-sync-external-store
 */
import { useMemo, useSyncExternalStore } from 'react';
import type { LiveState, LiveStore } from '../store.ts';

/**
 * Subscribes to the live store and returns `compute(state)`.
 * @example
 * const rate = useLiveValue(store, selectRate, 1000); // re-renders at most once per second
 */
export function useLiveValue<T>(store: LiveStore, compute: (state: LiveState) => T, throttleMs = 0): T {
  const subscribe = useMemo(
    () => (onChange: () => void) => {
      if (throttleMs <= 0) return store.subscribe(onChange);
      let last = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const unsubscribe = store.subscribe(() => {
        const now = performance.now();
        const wait = throttleMs - (now - last);
        if (wait <= 0) {
          last = now;
          onChange();
        } else {
          // Trailing call: the last change inside the window is still shown.
          timer ??= setTimeout(() => {
            timer = undefined;
            last = performance.now();
            onChange();
          }, wait);
        }
      });
      return () => {
        unsubscribe();
        clearTimeout(timer);
      };
    },
    [store, throttleMs],
  );

  // WHY a closure cache in useMemo: React may call getSnapshot many times per render; it
  // must return the same value until the store version changes.
  const getSnapshot = useMemo(() => {
    let cached: { version: number; value: T } | null = null;
    return () => {
      const state = store.getState();
      if (cached?.version !== state.version) cached = { version: state.version, value: compute(state) };
      return cached.value;
    };
  }, [store, compute]);

  return useSyncExternalStore(subscribe, getSnapshot);
}

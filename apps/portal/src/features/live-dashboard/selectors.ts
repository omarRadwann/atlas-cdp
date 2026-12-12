/**
 * WHAT   Selectors: small functions that turn the live store's mutable data into the values
 *        each widget shows.
 * WHY    Derived values (a rate, a newest-first list) are computed, never stored. Keeping the
 *        functions at module level makes them stable references, which `useLiveValue` needs
 *        for its snapshot cache.
 * TOPIC  Derived state; selector functions; returning fresh values from mutable sources.
 * HOW    Each selector reads `state.data` and returns a NEW value (copy) for the version it
 *        was called with. `useLiveValue` calls it at most once per store version.
 *        PITFALL: returning `data.byCity` itself (the same Map every time) would look
 *        "unchanged" to React (`Object.is`), so the table would never update.
 * TRADE-OFF  Copying the 1,000-item feed per version costs a little. It is bounded (one copy
 *        per throttled update) and keeps the view code simple and immutable.
 * SAY IT "Never store what you can compute; compute it in a stable selector."
 * SEE    apps/portal/src/features/live-dashboard/hooks/useLiveValue.ts, learn/state/derived-state
 */
import type { ChannelCounts } from '@atlas/domain/live-dashboard';
import type { LiveEvent, LiveState } from './store.ts';

/** Seconds averaged for the "events per second" tile. */
export const RATE_WINDOW_SECONDS = 10;

export interface Rates {
  /** Average events per second over the last 10 full seconds. */
  readonly current: number;
  /** The same for the 10 seconds before that (for the delta). */
  readonly previous: number;
}

/** @example useLiveValue(store, selectRates, 1000) */
export function selectRates(state: LiveState): Rates {
  const now = Date.now();
  const buckets = state.data.perSecond;
  return {
    current: buckets.ratePerSecond(now, RATE_WINDOW_SECONDS),
    previous: buckets.ratePerSecond(now, RATE_WINDOW_SECONDS, RATE_WINDOW_SECONDS),
  };
}

/** True once any event or snapshot arrived. @example useLiveValue(store, selectHasData) */
export function selectHasData(state: LiveState): boolean {
  return state.data.received > 0 || state.data.feed.size > 0;
}

export interface FeedView {
  /** Newest first. */
  readonly items: readonly LiveEvent[];
  readonly received: number;
}

/** @example const { items } = useLiveValue(store, selectFeed, 200) */
export function selectFeed(state: LiveState): FeedView {
  const feed = state.data.feed;
  const items: LiveEvent[] = new Array<LiveEvent>(feed.size);
  // Read the ring backwards: index 0 of the view is the newest event.
  let n = 0;
  for (let i = feed.size - 1; i >= 0; i--) {
    const event = feed.at(i);
    if (event) items[n++] = event;
  }
  items.length = n;
  return { items, received: state.data.received };
}

/** A copy of the per-city counts. @example useLiveValue(store, selectCityCounts, 1000) */
export function selectCityCounts(state: LiveState): Readonly<Record<string, number>> {
  return Object.fromEntries(state.data.byCity);
}

/** A copy of the per-channel counts. @example selectChannelCounts(store.getState()) */
export function selectChannelCounts(state: LiveState): ChannelCounts {
  return { ...state.data.byChannel };
}

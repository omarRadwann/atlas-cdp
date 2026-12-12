/**
 * WHAT   `useDebouncedValue`: returns a value that only updates after it stopped changing for `delayMs`.
 * WHY    The audience estimate is slow. Asking for it on every keystroke would queue many
 *        requests; we wait until the user pauses.
 * TOPIC  Debounce in React; effect cleanup.
 * HOW    Each change starts a timer; the cleanup of the previous effect clears the old timer,
 *        so only the last value in a burst gets through.
 * TRADE-OFF  Debounce adds delay even for a single change. Throttle would update during a
 *        burst, but would still send requests while the user is typing.
 * SAY IT "The effect cleanup cancels the previous timer; that IS the debounce."
 * SEE    apps/portal/src/features/segments/hooks/useAudienceEstimate.ts, apps/portal/src/shared/hooks/useDebouncedCallback.ts,
 *        learn/performance/debounce-throttle-cancel
 */
import { useEffect, useState } from 'react';

/**
 * A debounced copy of `value`.
 * @example const debouncedRoot = useDebouncedValue(root, 400);
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    // PITFALL: without this cleanup every keystroke would still fire, just later.
    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);
  return debounced;
}

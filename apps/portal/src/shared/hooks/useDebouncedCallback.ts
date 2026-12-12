/**
 * WHAT   `useDebouncedCallback`: wraps a function so it runs only after calls have stopped for
 *        `delayMs`. Also gives `flush` (run now) and `cancel`.
 * WHY    Without it, typing "aisha" writes the URL and sends a request five times (a, ai, ais...).
 *        With it, one request is sent after the user pauses. TanStack Query then cancels any
 *        request still in flight for an older key, so a slow old answer cannot replace a new one.
 * TOPIC  Debounce in React; refs for mutable values that do not render; effect cleanup.
 * HOW    The timer id and the latest callback live in refs (changing them must not re-render).
 *        Each call clears the previous timer. The returned functions are stable (same identity
 *        every render), so they are safe in effect dependencies and props.
 *        We debounce the EVENT (the write to the URL), not a copy of the state: debouncing a
 *        state copy needs an effect to sync it back, which fights the back button.
 * TRADE-OFF  Debounce adds a small delay to every search. `useDeferredValue` has no fixed delay
 *        but still renders for each keystroke and does not reduce network requests.
 * SAY IT "Debounce reduces how many requests start; the query signal cancels the ones no longer needed."
 * SEE    apps/portal/src/features/customers/components/CustomerFilters.tsx, apps/portal/src/shared/hooks/useDebouncedValue.ts,
 *        learn/performance/debounce-throttle-cancel
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';

export interface Debounced<Args extends unknown[]> {
  /** Schedule a call; a newer call replaces an older one that has not run yet. */
  run: (...args: Args) => void;
  /** Run the scheduled call now (e.g. on Enter). */
  flush: () => void;
  /** Drop the scheduled call. */
  cancel: () => void;
}

/**
 * A debounced version of `callback`.
 * @example
 * const search = useDebouncedCallback((text: string) => update({ search: text }), 300);
 * <input onChange={(e) => search.run(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search.flush()} />
 */
export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delayMs: number,
): Debounced<Args> {
  const callbackRef = useRef(callback);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Args | null>(null);

  // WHY a layout effect: the ref always holds the newest callback before any timer can fire,
  // so a debounced call never runs a stale closure.
  useLayoutEffect(() => {
    callbackRef.current = callback;
  });

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
  }, []);

  const flush = useCallback(() => {
    const args = pending.current;
    cancel();
    if (args) callbackRef.current(...args);
  }, [cancel]);

  const run = useCallback(
    (...args: Args) => {
      if (timer.current !== null) clearTimeout(timer.current);
      pending.current = args;
      timer.current = setTimeout(flush, delayMs);
    },
    [delayMs, flush],
  );

  // PITFALL: without this cleanup a timer can fire after unmount and update a page that is gone.
  useEffect(() => cancel, [cancel]);

  return useMemo(() => ({ run, flush, cancel }), [run, flush, cancel]);
}

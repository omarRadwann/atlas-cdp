/**
 * WHAT   `usePrefetchCustomer`: starts loading a customer's profile when the pointer rests on a
 *        row or the keyboard focuses its link, before the user clicks.
 * WHY    The gap between "hover" and "click" is often 200-400 ms, about the same as our mock
 *        latency. Prefetching in that gap makes Customer 360 open with data already in the cache.
 * TOPIC  TanStack Query prefetching (`queryClient.query`); perceived performance; keyboard parity.
 * HOW    `queryClient.query` (the newer replacement for `prefetchQuery`) with the SAME options
 *        as the 360 page, so the cache entry matches.
 *        It respects `staleTime`: a second hover within 30 s does nothing. A short timer skips
 *        rows the pointer only passes over on its way somewhere else.
 * TRADE-OFF  Prefetching can load profiles that are never opened (wasted requests). The small
 *        delay and the stale time keep that cost low.
 * SAY IT "Prefetch on intent: hover and focus warm the cache with the same query options the page uses."
 * SEE    apps/portal/src/features/customers/api.ts, apps/portal/src/features/customers/routes/Customer360Route.tsx
 */
import { noop, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerDetailQuery } from '../api.ts';

const INTENT_DELAY_MS = 80;

/**
 * Returns `prefetch(id)` (call on mouse enter / focus) and `cancel()` (call on mouse leave).
 * @example
 * const { prefetch, cancel } = usePrefetchCustomer();
 * <tr onMouseEnter={() => prefetch(row.id)} onMouseLeave={cancel} />
 */
export function usePrefetchCustomer() {
  const http = useHttpClient();
  const queryClient = useQueryClient();
  // WHY a ref: the timer id is not something to render; storing it in state would re-render.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const prefetch = useCallback(
    (id: string) => {
      cancel();
      timer.current = setTimeout(() => {
        // `query()` returns fresh cached data without a request; errors are ignored here because
        // the 360 page will show them properly if the user opens it.
        void queryClient.query(customerDetailQuery(http, id)).catch(noop);
      }, INTENT_DELAY_MS);
    },
    [cancel, http, queryClient],
  );

  // Cleanup: a timer must not fire after the list has unmounted.
  useEffect(() => cancel, [cancel]);

  return { prefetch, cancel };
}

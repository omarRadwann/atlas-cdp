/**
 * WHAT   Creates the TanStack Query client with the app's defaults, and types its errors.
 * WHY    Server state needs caching, de-duplication, retries and cancellation. The defaults
 *        here decide how fresh data is and when to retry.
 * TOPIC  TanStack Query v5: QueryClient defaults; retry policy; module augmentation (`Register`).
 * HOW    - `staleTime` 30 s: data is fresh for 30 s, so navigating back does not refetch.
 *        - Retry network/5xx up to 2 times, but never 4xx (a 403 will not fix itself) and
 *          never aborted requests.
 *        - `Register.defaultError` tells TypeScript that `query.error` is an ApiException.
 * TRADE-OFF  A longer staleTime means fewer requests but older data on screen.
 * SAY IT "Do not retry client errors; retry transient ones with a small budget."
 * SEE    apps/portal/src/shared/api/api-exception.ts, learn/state/server-vs-client-state
 */
import { QueryClient } from '@tanstack/react-query';
import { ApiException, toApiError } from '@/shared/api/api-exception.ts';

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: ApiException;
  }
}

/** Retry rule shared by queries. @example shouldRetry(0, new ApiException({ kind: 'http', status: 403, ... })) // false */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  const apiError = toApiError(error);
  if (apiError.kind === 'aborted' || apiError.kind === 'validation') return false;
  if (apiError.kind === 'http' && apiError.status < 500) return false;
  return failureCount < 2;
}

/**
 * Creates a QueryClient (a new one per app and per test, so caches never leak).
 * @example const queryClient = createQueryClient();
 */
export function createQueryClient(options: { retry?: boolean } = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: options.retry === false ? false : shouldRetry,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
}

/**
 * WHAT   `useAudienceEstimate`: the live "about N customers" number for the current rule tree.
 * WHY    It must feel live but must not flood a slow endpoint, must never show an old answer
 *        as if it were new, and must not show "0" for a rule that is still invalid.
 * TOPIC  Debounce + cancel with TanStack Query; `placeholderData: keepPreviousData`.
 * HOW    1. Debounce the tree (400 ms).
 *        2. Use it in the query key. A new key starts a new request; the old query loses its
 *           observer and TanStack Query aborts it through the `signal` we passed to fetch.
 *        3. `keepPreviousData` keeps showing the last number while the new one loads;
 *           `isPlaceholderData` tells the UI to dim it ("stale").
 *        4. The query is disabled while the tree has validation issues.
 * TRADE-OFF  A 400 ms pause feels responsive yet saves most requests. A Web Worker could
 *        estimate locally with zero latency, but would need the customer data in the browser.
 * SAY IT "Debounce the input, put it in the key, pass the signal: TanStack cancels the rest."
 * SEE    apps/portal/src/features/segments/api.ts, apps/portal/src/features/segments/components/AudienceEstimate.tsx
 */
import type { SegmentGroup } from '@atlas/domain/segments';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { estimateQuery } from '../api.ts';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue.ts';

export const ESTIMATE_DEBOUNCE_MS = 400;

export interface AudienceEstimateOptions {
  readonly valid: boolean;
  readonly sampleLimit?: number;
  readonly segmentId?: string | null;
}

/**
 * The debounced, cancellable estimate for `root`.
 * @example const { estimate, isStale } = useAudienceEstimate(root, { valid: issues.length === 0 });
 */
export function useAudienceEstimate(root: SegmentGroup, options: AudienceEstimateOptions) {
  const http = useHttpClient();
  const debouncedRoot = useDebouncedValue(root, ESTIMATE_DEBOUNCE_MS);
  const query = useQuery({
    ...estimateQuery(http, {
      root: debouncedRoot,
      sampleLimit: options.sampleLimit ?? 20,
      segmentId: options.segmentId ?? null,
    }),
    enabled: options.valid,
    placeholderData: keepPreviousData,
  });
  const waiting = debouncedRoot !== root;
  return {
    estimate: query.data,
    /** True while the shown number belongs to an older tree. */
    isStale: query.isPlaceholderData || waiting || query.isFetching,
    isLoading: query.isPending && options.valid,
    error: query.error,
    refetch: query.refetch,
  };
}

/**
 * WHAT   The Segments repository: query keys, query options and fetch functions for every endpoint.
 * WHY    Components should not know URLs, methods or schemas. They ask for "the segment list"
 *        or "save this segment", and this file hides how that happens.
 * TOPIC  Repository pattern; TanStack Query key factories and `queryOptions`; cancellation.
 * HOW    `segmentKeys` builds keys from general to specific, so `invalidateQueries({ queryKey:
 *        segmentKeys.lists() })` refreshes every list. Each `...Query` function returns
 *        `queryOptions(...)`, which keeps key and data types together and can be passed to
 *        `useQuery`, `prefetchQuery` or `fetchQuery`. Every queryFn forwards the `signal`, so
 *        TanStack Query can abort a request nobody is waiting for any more.
 * TRADE-OFF  The estimate is a POST used as a query (it reads, it does not change data).
 *        A GET with the tree in the URL would hit URL length limits.
 * SAY IT "Query options are the unit of reuse: the same object feeds useQuery, prefetch and fetchQuery."
 * SEE    apps/portal/src/shared/api/http-client.ts, packages/mock-server/src/segments/handlers.ts,
 *        learn/state/server-vs-client-state
 */
import {
  EstimateSchema,
  SegmentFieldListSchema,
  SegmentListSchema,
  SegmentSchema,
  type SegmentDraft,
  type SegmentGroup,
  type SegmentUpdate,
} from '@atlas/domain/segments';
import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import type { HttpClient } from '@/shared/api/http-client.ts';

export interface SegmentListFilters {
  readonly q: string;
}

export interface EstimateParams {
  readonly root: SegmentGroup;
  readonly sampleLimit: number;
  /** When set, the server remembers the size for this segment's list row. */
  readonly segmentId: string | null;
}

/** Query key factory for the feature. @example segmentKeys.detail('seg_1') */
export const segmentKeys = {
  all: ['segments'] as const,
  lists: () => [...segmentKeys.all, 'list'] as const,
  list: (filters: SegmentListFilters) => [...segmentKeys.lists(), filters] as const,
  details: () => [...segmentKeys.all, 'detail'] as const,
  detail: (id: string) => [...segmentKeys.details(), id] as const,
  fields: () => [...segmentKeys.all, 'fields'] as const,
  // WHY the whole tree in the key: the cache entry IS "the estimate for this exact tree".
  estimate: (params: EstimateParams) => [...segmentKeys.all, 'estimate', params] as const,
};

/**
 * The segment list, filtered by name.
 * @example useQuery(segmentListQuery(http, { q: 'gold' }))
 */
export const segmentListQuery = (http: HttpClient, filters: SegmentListFilters) =>
  queryOptions({
    queryKey: segmentKeys.list(filters),
    queryFn: ({ signal }) => http.get('/segments', SegmentListSchema, { query: { q: filters.q || null }, signal }),
  });

/**
 * One saved segment (with its rule tree and version).
 * @example useQuery(segmentDetailQuery(http, 'seg_1'))
 */
export const segmentDetailQuery = (http: HttpClient, id: string) =>
  queryOptions({
    queryKey: segmentKeys.detail(id),
    queryFn: ({ signal }) => http.get(`/segments/${encodeURIComponent(id)}`, SegmentSchema, { signal }),
  });

/**
 * The field catalog. It changes almost never, so it stays fresh for the whole session.
 * @example useQuery(segmentFieldsQuery(http))
 */
export const segmentFieldsQuery = (http: HttpClient) =>
  queryOptions({
    queryKey: segmentKeys.fields(),
    queryFn: ({ signal }) => http.get('/segment-fields', SegmentFieldListSchema, { signal }),
    staleTime: Number.POSITIVE_INFINITY,
  });

/**
 * The audience estimate for a tree. Slow on the server on purpose.
 * @example useQuery(estimateQuery(http, { root, sampleLimit: 20, segmentId: null }))
 */
export const estimateQuery = (http: HttpClient, params: EstimateParams) =>
  queryOptions({
    queryKey: segmentKeys.estimate(params),
    queryFn: ({ signal }) =>
      http.post(
        '/segments/estimate',
        { root: params.root, sampleLimit: params.sampleLimit },
        EstimateSchema,
        // PITFALL: forgetting `signal` means a superseded estimate still runs to the end.
        { signal, query: { segmentId: params.segmentId } },
      ),
    staleTime: 60_000,
  });

/** POST a new segment. @example await createSegment(http, draft) */
export function createSegment(http: HttpClient, draft: SegmentDraft) {
  return http.post('/segments', draft, SegmentSchema);
}

/** PUT a segment with the version it was based on (409 when stale). @example await updateSegment(http, id, update) */
export function updateSegment(http: HttpClient, id: string, update: SegmentUpdate) {
  return http.put(`/segments/${encodeURIComponent(id)}`, update, SegmentSchema);
}

/** DELETE a segment. @example await deleteSegment(http, 'seg_2') */
export function deleteSegment(http: HttpClient, id: string) {
  return http.delete(`/segments/${encodeURIComponent(id)}`, z.undefined());
}

/** Demo helper: the mock server pretends a teammate saved this segment. @example await simulateTeammateEdit(http, id) */
export function simulateTeammateEdit(http: HttpClient, id: string) {
  return http.post(`/segments/${encodeURIComponent(id)}/simulate-edit`, {}, SegmentSchema);
}

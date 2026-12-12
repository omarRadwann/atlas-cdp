/**
 * WHAT   The identity graph API layer: query keys, query options, mutation functions, and
 *        `runEffect`, which turns an undo/redo "effect" into the matching API call.
 * WHY    Components should not know URLs or schemas. They ask for "the neighbourhood of
 *        customer X at depth 2" and get typed, validated data (Repository pattern).
 * TOPIC  TanStack Query: key factories, `queryOptions`, cache policy per query; zod parsing
 *        through HttpClient; effects as data.
 * HOW    - Keys go from general to specific: ['identity-graph'] > [..., 'neighbourhood', {...}].
 *        - The neighbourhood is a WORKING COPY the user edits (merge, split, expand), so it
 *          never refetches by itself (`staleTime: Infinity`, no refetch on focus); the page
 *          reloads it on purpose.
 *        - `IdentityEffect` describes a server change as plain data ({ type: 'merge', body }).
 *          Undo and redo produce effects; `runEffect` sends them.
 * TRADE-OFF  A never-stale working copy can drift from the server if someone else edits the
 *        same profile; a real product would add versions (409 on conflict) like segments do.
 * SAY IT "The API module is the only place that knows URLs; components get typed data by key."
 * SEE    apps/portal/src/features/identity-graph/store.ts, docs/FOUNDATION-GUIDE.md section 5
 */
import {
  GraphSampleSchema,
  MergeResponseSchema,
  NeighborsResponseSchema,
  NeighbourhoodResponseSchema,
  SplitResponseSchema,
  type MergeRequest,
  type MergeResponse,
  type SplitRequest,
  type SplitResponse,
} from '@atlas/domain/identity-graph';
import { queryOptions } from '@tanstack/react-query';
import type { HttpClient } from '@/shared/api/http-client.ts';

export const identityKeys = {
  all: ['identity-graph'] as const,
  neighbourhoods: () => [...identityKeys.all, 'neighbourhood'] as const,
  neighbourhood: (customerId: string, depth: number) =>
    [...identityKeys.neighbourhoods(), { customerId, depth }] as const,
  neighbors: (nodeId: string) => [...identityKeys.all, 'neighbors', nodeId] as const,
  samples: () => [...identityKeys.all, 'sample'] as const,
  sample: (size: number) => [...identityKeys.samples(), size] as const,
};

/**
 * The BFS neighbourhood of one customer.
 * @example useQuery(neighbourhoodQuery(http, 'cus_000001', 2))
 */
export function neighbourhoodQuery(http: HttpClient, customerId: string, depth: number) {
  return queryOptions({
    queryKey: identityKeys.neighbourhood(customerId, depth),
    queryFn: ({ signal }) =>
      http.get(`/identity/${encodeURIComponent(customerId)}`, NeighbourhoodResponseSchema, {
        query: { depth },
        signal,
      }),
    // WHY: the page copies this into an editable store; a background refetch must not
    // silently replace the user's working copy (and wipe undo history).
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
}

/**
 * One hop around any node ("expand").
 * @example await queryClient.fetchQuery(neighborsQuery(http, nodeId))
 */
export function neighborsQuery(http: HttpClient, nodeId: string) {
  return queryOptions({
    queryKey: identityKeys.neighbors(nodeId),
    queryFn: ({ signal }) =>
      http.get(`/identity/node/${encodeURIComponent(nodeId)}/neighbors`, NeighborsResponseSchema, { signal }),
    staleTime: 60_000,
  });
}

/**
 * The big compact sample for the canvas renderer.
 * @example useQuery(sampleQuery(http, 5000))
 */
export function sampleQuery(http: HttpClient, size: number) {
  return queryOptions({
    queryKey: identityKeys.sample(size),
    queryFn: ({ signal }) => http.get('/identity/sample', GraphSampleSchema, { query: { size }, signal }),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

/** @example await mergeIdentities(http, { keepId, mergeId }) */
export function mergeIdentities(http: HttpClient, body: MergeRequest): Promise<MergeResponse> {
  return http.post('/identity/merge', body, MergeResponseSchema);
}

/** @example await splitIdentity(http, { personId, move: [deviceId] }) */
export function splitIdentity(http: HttpClient, body: SplitRequest): Promise<SplitResponse> {
  return http.post('/identity/split', body, SplitResponseSchema);
}

/** A server change described as data. Undo/redo commands produce these. */
export type IdentityEffect =
  { readonly type: 'merge'; readonly body: MergeRequest } | { readonly type: 'split'; readonly body: SplitRequest };

/**
 * Sends an effect to the server.
 * @example await runEffect(http, { type: 'merge', body: { keepId, mergeId } });
 */
export async function runEffect(http: HttpClient, effect: IdentityEffect): Promise<void> {
  if (effect.type === 'merge') await mergeIdentities(http, effect.body);
  else await splitIdentity(http, effect.body);
}

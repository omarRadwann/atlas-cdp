/**
 * WHAT   Mock endpoints of the identity graph: neighbourhood, direct neighbours, merge, split
 *        and the big sample.
 * WHY    The explorer needs a real-feeling API: it pages through a huge graph one
 *        neighbourhood at a time, and merge/split must be checked and stored by the "server".
 * TOPIC  MSW request handlers; REST design for graph data; validation at the boundary;
 *        permissions on the server (read vs write).
 * HOW    - GET  /api/identity/sample?size=5000            compact graph for the canvas renderer
 *        - GET  /api/identity/node/:id/neighbors          one hop around any node ("expand")
 *        - POST /api/identity/merge   { keepId, mergeId } needs `identity:write`
 *        - POST /api/identity/split   { personId, move, keepShared?, target? }
 *        - GET  /api/identity/:customerId?depth=2         BFS neighbourhood of a customer
 *        Bodies are parsed with the shared zod schemas. Domain errors (for example "not
 *        linked") become 422 with the error kind as the `code`, so the UI can explain them.
 *        Email and phone values are masked unless the role has `pii:read`.
 * TRADE-OFF  REST endpoints per question are simple to mock and cache. A graph query
 *        language (GraphQL, Gremlin) would be more flexible but needs a real engine.
 * SAY IT "The server validates, enforces permissions and masks PII; the client never has to trust itself."
 * SEE    packages/mock-server/src/identity-graph/graph-store.ts, packages/domain/src/identity-graph/schema.ts
 */
import { IdentityNodeIdSchema } from '@atlas/domain';
import {
  MAX_NEIGHBOURHOOD_DEPTH,
  MAX_NEIGHBOURHOOD_NODES,
  MergeRequestSchema,
  SAMPLE_SIZE_LIMITS,
  SplitRequestSchema,
  type IdentityOpError,
  type MergeResponse,
  type NeighborsResponse,
  type NeighbourhoodResponse,
  type SplitResponse,
} from '@atlas/domain/identity-graph';
import { HttpResponse, http, type AnyHandler } from 'msw';
import { indexOfCustomerId } from '../db/customers.ts';
import { apiRoute, errorResponse } from '../middleware/api-route.ts';
import {
  buildSample,
  directNeighbours,
  getNode,
  maskGraph,
  maskPatch,
  mergeInStore,
  neighbourhood,
  personIdAt,
  splitInStore,
} from './graph-store.ts';

/** Reads an integer query value and keeps it inside [min, max]. */
function intParam(url: URL, name: string, fallback: number, min: number, max: number): number {
  const raw = url.searchParams.get(name);
  const value = raw === null ? fallback : Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** Turns a domain refusal into an HTTP answer with a readable message. */
function opErrorResponse(error: IdentityOpError): Response {
  switch (error.kind) {
    case 'not-found':
      return errorResponse(404, error.kind, `No node ${error.id}.`);
    case 'not-a-person':
      return errorResponse(422, error.kind, `${error.id} is not a person.`);
    case 'same-person':
      return errorResponse(422, error.kind, 'A person cannot be merged into itself.');
    case 'not-linked':
      return errorResponse(422, error.kind, `${error.identifierId} is not linked to this person.`);
    case 'empty-selection':
      return errorResponse(422, error.kind, 'Choose at least one identifier to split off.');
    case 'already-exists':
      return errorResponse(409, error.kind, `${error.id} already exists.`);
  }
}

export const handlers: AnyHandler[] = [
  // PITFALL: this must come before '/api/identity/:customerId', or "sample" is read as a customer id.
  http.get(
    '*/api/identity/sample',
    apiRoute({ permission: 'identity:read' }, ({ url, session }) => {
      const size = intParam(url, 'size', SAMPLE_SIZE_LIMITS.default, SAMPLE_SIZE_LIMITS.min, SAMPLE_SIZE_LIMITS.max);
      return HttpResponse.json(buildSample(size, session));
    }),
  ),

  http.get<{ id: string }>(
    '*/api/identity/node/:id/neighbors',
    apiRoute<{ id: string }>({ permission: 'identity:read' }, ({ params, session }) => {
      const id = IdentityNodeIdSchema.safeParse(params.id);
      if (!id.success || !getNode(id.data)) return errorResponse(404, 'not_found', 'No such node.');
      const body: NeighborsResponse = { nodeId: id.data, graph: maskGraph(directNeighbours(id.data), session) };
      return HttpResponse.json(body);
    }),
  ),

  http.post(
    '*/api/identity/merge',
    apiRoute({ permission: 'identity:write' }, async ({ request, session }) => {
      const body = MergeRequestSchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return errorResponse(400, 'bad_request', 'Body must be { keepId, mergeId }.');
      const result = mergeInStore(body.data.keepId, body.data.mergeId);
      if (!result.ok) return opErrorResponse(result.error);
      const response: MergeResponse = { ...result.value, patch: maskPatch(result.value.patch, session) };
      return HttpResponse.json(response);
    }),
  ),

  http.post(
    '*/api/identity/split',
    apiRoute({ permission: 'identity:write' }, async ({ request, session }) => {
      const body = SplitRequestSchema.safeParse(await request.json().catch(() => null));
      if (!body.success)
        return errorResponse(400, 'bad_request', 'Body must be { personId, move, keepShared?, target? }.');
      const { personId, move, keepShared = [], target } = body.data;
      const result = splitInStore(personId, move, keepShared, target);
      if (!result.ok) return opErrorResponse(result.error);
      const response: SplitResponse = { target: result.value.target, patch: maskPatch(result.value.patch, session) };
      return HttpResponse.json(response);
    }),
  ),

  http.get<{ customerId: string }>(
    '*/api/identity/:customerId',
    apiRoute<{ customerId: string }>({ permission: 'identity:read' }, ({ params, url, session }) => {
      const index = indexOfCustomerId(params.customerId);
      if (index === null) return errorResponse(404, 'not_found', 'No such customer.');
      const rootId = personIdAt(index);
      if (!getNode(rootId)) {
        return errorResponse(404, 'merged', 'This customer profile was merged into another profile.');
      }
      const depth = intParam(url, 'depth', 2, 0, MAX_NEIGHBOURHOOD_DEPTH);
      const { graph, truncated } = neighbourhood(rootId, depth, MAX_NEIGHBOURHOOD_NODES);
      const body: NeighbourhoodResponse = { rootId, depth, truncated, graph: maskGraph(graph, session) };
      return HttpResponse.json(body);
    }),
  ),
];

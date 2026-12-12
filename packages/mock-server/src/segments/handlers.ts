/**
 * WHAT   Mock endpoints for segments: list, create, read, update (versioned), delete,
 *        the slow audience estimate, the field catalog, and a "teammate edit" simulator.
 * WHY    The builder must face real server behaviour: validation errors, 403 for viewers,
 *        409 when someone else saved first, and an estimate that takes a while.
 * TOPIC  MSW handlers; validation at the boundary; optimistic concurrency (409); slow endpoints.
 * HOW    Every handler goes through `apiRoute` (latency, failure injection, permissions).
 *        Bodies are parsed with the domain's zod schemas, then checked with `validateSegment`.
 *        PUT compares the body's `version` with the stored one and answers 409 when stale.
 *        The estimate adds extra delay on purpose, so the UI must debounce and cancel.
 * TRADE-OFF  The 409 body only says "conflict"; the client fetches the latest copy itself.
 *        Sending the current copy in the 409 body saves a request but couples the error format
 *        to the resource.
 * SAY IT "The server re-validates everything the client sends; client validation is only for UX."
 * SEE    packages/mock-server/src/segments/store.ts, packages/mock-server/src/segments/estimate.ts,
 *        apps/portal/src/features/segments/api.ts
 */
import {
  EstimateRequestSchema,
  SEGMENT_FIELDS,
  SegmentDraftSchema,
  SegmentUpdateSchema,
  validateSegment,
  type SegmentGroup,
} from '@atlas/domain/segments';
import { HttpResponse, delay, http, type AnyHandler } from 'msw';
import { getSettings } from '../db/settings.ts';
import { apiRoute, errorResponse } from '../middleware/api-route.ts';
import { estimateAudience } from './estimate.ts';
import {
  createSegment,
  deleteSegment,
  getSegment,
  listSegments,
  setSegmentSize,
  simulateTeammateEdit,
  toSummary,
  updateSegment,
} from './store.ts';

type IdParams = { id: string };

async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}

/** 422 with the first problem, or null when the tree is valid. */
function invalidTree(root: SegmentGroup): Response | null {
  const issues = validateSegment(root);
  const first = issues[0];
  return first ? errorResponse(422, `segment_${first.code}`, first.message) : null;
}

export const handlers: AnyHandler[] = [
  http.get(
    '*/api/segment-fields',
    apiRoute({ permission: 'segments:read' }, () => HttpResponse.json({ fields: SEGMENT_FIELDS })),
  ),

  http.get(
    '*/api/segments',
    apiRoute({ permission: 'segments:read' }, ({ url }) =>
      HttpResponse.json({ items: listSegments(url.searchParams.get('q') ?? '').map(toSummary) }),
    ),
  ),

  // Registered before '/api/segments/:id' style routes so "estimate" is never read as an id.
  http.post(
    '*/api/segments/estimate',
    apiRoute({ permission: 'segments:read' }, async ({ request, url }) => {
      const body = EstimateRequestSchema.safeParse(await readJson(request));
      if (!body.success) return errorResponse(400, 'bad_request', 'Body must be { root, sampleLimit? }.');
      const invalid = invalidTree(body.data.root);
      if (invalid) return invalid;
      // Slow on purpose (only when the dev latency is on, so tests stay fast).
      const { latencyMaxMs } = getSettings();
      if (latencyMaxMs > 0) await delay(500 + Math.random() * 700);
      // PITFALL: a cancelled request still reaches here; a real server would stop the work.
      if (request.signal.aborted) return errorResponse(499, 'client_closed', 'The client cancelled the request.');
      const estimate = estimateAudience(body.data.root, body.data.sampleLimit);
      const segmentId = url.searchParams.get('segmentId');
      if (segmentId) setSegmentSize(segmentId, estimate.count);
      return HttpResponse.json(estimate);
    }),
  ),

  http.post(
    '*/api/segments',
    apiRoute({ permission: 'segments:write' }, async ({ request, session }) => {
      const body = SegmentDraftSchema.safeParse(await readJson(request));
      if (!body.success) {
        return errorResponse(400, 'bad_request', body.error.issues[0]?.message ?? 'Invalid segment.');
      }
      const invalid = invalidTree(body.data.root);
      if (invalid) return invalid;
      const segment = createSegment(body.data, session?.user.name ?? 'Unknown');
      return HttpResponse.json(segment, { status: 201 });
    }),
  ),

  http.get<IdParams>(
    '*/api/segments/:id',
    apiRoute<IdParams>({ permission: 'segments:read' }, ({ params }) => {
      const segment = getSegment(params.id);
      return segment ? HttpResponse.json(segment) : errorResponse(404, 'not_found', 'No such segment.');
    }),
  ),

  http.put<IdParams>(
    '*/api/segments/:id',
    apiRoute<IdParams>({ permission: 'segments:write' }, async ({ params, request }) => {
      const body = SegmentUpdateSchema.safeParse(await readJson(request));
      if (!body.success) {
        return errorResponse(400, 'bad_request', body.error.issues[0]?.message ?? 'Invalid segment.');
      }
      const invalid = invalidTree(body.data.root);
      if (invalid) return invalid;
      const { version, ...draft } = body.data;
      const outcome = updateSegment(params.id, draft, version);
      switch (outcome.kind) {
        case 'ok':
          return HttpResponse.json(outcome.segment);
        case 'conflict':
          return errorResponse(
            409,
            'version_conflict',
            `Someone saved version ${String(outcome.current.version)} after your version ${String(version)}.`,
          );
        case 'missing':
          return errorResponse(404, 'not_found', 'No such segment.');
      }
    }),
  ),

  http.delete<IdParams>(
    '*/api/segments/:id',
    apiRoute<IdParams>({ permission: 'segments:write' }, ({ params }) =>
      deleteSegment(params.id)
        ? new HttpResponse(null, { status: 204 })
        : errorResponse(404, 'not_found', 'No such segment.'),
    ),
  ),

  // Demo helper: lets the reader trigger a real 409 without a second browser.
  http.post<IdParams>(
    '*/api/segments/:id/simulate-edit',
    apiRoute<IdParams>({ permission: 'segments:write' }, ({ params }) => {
      const segment = simulateTeammateEdit(params.id);
      return segment ? HttpResponse.json(segment) : errorResponse(404, 'not_found', 'No such segment.');
    }),
  ),
];

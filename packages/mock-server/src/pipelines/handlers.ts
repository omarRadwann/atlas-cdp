/**
 * WHAT   Mock REST endpoints for pipelines: list, create, read, versioned save, run, latest run,
 *        and a "teammate edit" helper that creates a conflict on purpose.
 * WHY    The canvas needs a back end that behaves like a real one: it checks permissions,
 *        validates bodies, refuses stale saves with 409, and runs jobs in the background.
 * TOPIC  REST design: 201 Created, 202 Accepted, 409 Conflict, 422 Unprocessable;
 *        validation at the boundary with zod; server-side rules shared with the client.
 * HOW    GET    /api/pipelines              -> summaries (pipelines:read)
 *        POST   /api/pipelines              -> 201 + pipeline (pipelines:write)
 *        GET    /api/pipelines/:id          -> pipeline or 404
 *        PUT    /api/pipelines/:id          -> 200 + new version, or 409 `version_conflict`
 *        POST   /api/pipelines/:id/run      -> 202 + { runId, topic }; progress goes to the topic.
 *                                              422 if `validatePipeline` finds errors,
 *                                              403 if the `pipeline-run` flag is off,
 *                                              409 if a run is already going.
 *        GET    /api/pipelines/:id/run      -> latest RunState or null (resync after reconnect)
 *        POST   /api/pipelines/:id/simulate-edit -> bumps the version (demo of a conflict)
 * TRADE-OFF  The run endpoint saves nothing: it runs the last SAVED version. The client saves
 *        first. A real API might accept the graph in the run request instead.
 * SAY IT "The server re-validates everything the client already checked, because the client can be bypassed."
 * SEE    packages/mock-server/src/pipelines/store.ts, packages/mock-server/src/pipelines/runner.ts
 */
import {
  CreatePipelineBodySchema,
  isRunnable,
  pipelineRunTopic,
  SavePipelineBodySchema,
  validatePipeline,
  VERSION_CONFLICT_CODE,
  type RunStarted,
} from '@atlas/domain/pipelines';
import { HttpResponse, http, type AnyHandler } from 'msw';
import { listFlags } from '../flags/store.ts';
import { apiRoute, errorResponse } from '../middleware/api-route.ts';
import { getLatestRun, isRunning, startRun } from './runner.ts';
import { createPipeline, getPipeline, listPipelines, simulateTeammateEdit, updatePipeline } from './store.ts';

type IdParams = { id: string };

const notFound = (id: string) => errorResponse(404, 'not_found', `No pipeline with id "${id}".`);

export const handlers: AnyHandler[] = [
  http.get(
    '*/api/pipelines',
    apiRoute({ permission: 'pipelines:read' }, () => HttpResponse.json(listPipelines())),
  ),

  http.post(
    '*/api/pipelines',
    apiRoute({ permission: 'pipelines:write' }, async ({ request }) => {
      const body = CreatePipelineBodySchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return errorResponse(400, 'bad_request', 'Body must be { name, template?, segmentName? }.');
      return HttpResponse.json(createPipeline(body.data.name, body.data.template, body.data.segmentName), {
        status: 201,
      });
    }),
  ),

  http.get<IdParams>(
    '*/api/pipelines/:id',
    apiRoute<IdParams>({ permission: 'pipelines:read' }, ({ params }) => {
      const pipeline = getPipeline(params.id);
      return pipeline ? HttpResponse.json(pipeline) : notFound(params.id);
    }),
  ),

  http.put<IdParams>(
    '*/api/pipelines/:id',
    apiRoute<IdParams>({ permission: 'pipelines:write' }, async ({ params, request }) => {
      const body = SavePipelineBodySchema.safeParse(await request.json().catch(() => null));
      if (!body.success) {
        const first = body.error.issues[0];
        return errorResponse(
          400,
          'bad_request',
          `Invalid pipeline: ${first?.path.join('.') ?? ''} ${first?.message ?? ''}`.trim(),
        );
      }
      const result = updatePipeline(params.id, body.data);
      switch (result.kind) {
        case 'ok':
          return HttpResponse.json(result.pipeline);
        case 'not-found':
          return notFound(params.id);
        case 'conflict':
          return errorResponse(
            409,
            VERSION_CONFLICT_CODE,
            `This pipeline was changed elsewhere (now version ${result.current.version}, you started from ${body.data.baseVersion}).`,
          );
      }
    }),
  ),

  http.post<IdParams>(
    '*/api/pipelines/:id/run',
    apiRoute<IdParams>({ permission: 'pipelines:write' }, ({ params }) => {
      // Flags are enforced on the server too; hiding a button is not security.
      if (listFlags().find((flag) => flag.key === 'pipeline-run')?.enabled === false) {
        return errorResponse(403, 'flag_off', 'Pipeline runs are switched off (flag "pipeline-run").');
      }
      const pipeline = getPipeline(params.id);
      if (!pipeline) return notFound(params.id);
      if (!isRunnable(validatePipeline(pipeline))) {
        return errorResponse(
          422,
          'invalid_pipeline',
          'The saved pipeline has errors. Fix them and save before running.',
        );
      }
      if (isRunning(pipeline.id)) return errorResponse(409, 'run_in_progress', 'A run is already in progress.');
      const runId = startRun(pipeline);
      const answer: RunStarted = { runId, pipelineId: pipeline.id, topic: pipelineRunTopic(pipeline.id) };
      return HttpResponse.json(answer, { status: 202 });
    }),
  ),

  http.get<IdParams>(
    '*/api/pipelines/:id/run',
    apiRoute<IdParams>({ permission: 'pipelines:read' }, ({ params }) => {
      if (!getPipeline(params.id)) return notFound(params.id);
      return HttpResponse.json(getLatestRun(params.id));
    }),
  ),

  http.post<IdParams>(
    '*/api/pipelines/:id/simulate-edit',
    apiRoute<IdParams>({ permission: 'pipelines:write' }, ({ params }) => {
      const pipeline = simulateTeammateEdit(params.id);
      return pipeline ? HttpResponse.json(pipeline) : notFound(params.id);
    }),
  ),
];

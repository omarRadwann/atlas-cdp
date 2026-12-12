/**
 * WHAT   The pipelines API for the portal: query keys, query options and plain request functions.
 * WHY    Components should not know URLs, methods or schemas. They ask for "the pipeline list"
 *        or "save this graph"; this file knows how (Repository pattern).
 * TOPIC  TanStack Query: query key factories, `queryOptions`, cancellation with `signal`;
 *        zod parsing at the boundary.
 * HOW    Keys go from general to specific: ['pipelines'] > ['pipelines', 'list'] >
 *        ['pipelines', 'detail', id]. Invalidating ['pipelines', 'list'] refreshes every list.
 *        Every response is parsed with a domain schema inside `HttpClient`.
 * TRADE-OFF  The editor does NOT render from the detail query after the first load: the canvas
 *        draft lives in the Zustand store. Server state seeds client state once; mixing the
 *        two on every refetch would overwrite the user's unsaved work.
 * SAY IT "Query keys are a hierarchy, so I can invalidate a whole family with one prefix."
 * SEE    apps/portal/src/shared/api/http-client.ts, packages/mock-server/src/pipelines/handlers.ts
 */
import {
  LatestRunSchema,
  PipelineSchema,
  PipelineSummaryListSchema,
  RunStartedSchema,
  type CreatePipelineBody,
  type Pipeline,
  type RunStarted,
  type SavePipelineBody,
} from '@atlas/domain/pipelines';
import { queryOptions } from '@tanstack/react-query';
import type { HttpClient } from '@/shared/api/http-client.ts';

export const pipelineKeys = {
  all: ['pipelines'] as const,
  lists: () => [...pipelineKeys.all, 'list'] as const,
  detail: (id: string) => [...pipelineKeys.all, 'detail', id] as const,
  latestRun: (id: string) => [...pipelineKeys.all, 'detail', id, 'run'] as const,
};

/**
 * All pipelines (summaries).
 * @example const query = useQuery(pipelineListQuery(http));
 */
export const pipelineListQuery = (http: HttpClient) =>
  queryOptions({
    queryKey: pipelineKeys.lists(),
    queryFn: ({ signal }) => http.get('/pipelines', PipelineSummaryListSchema, { signal }),
  });

/**
 * One pipeline. `staleTime: Infinity`: the editor owns the draft after the first load.
 * @example const query = useQuery(pipelineDetailQuery(http, 'pip_seed1'));
 */
export const pipelineDetailQuery = (http: HttpClient, id: string) =>
  queryOptions({
    queryKey: pipelineKeys.detail(id),
    queryFn: ({ signal }) => http.get(`/pipelines/${encodeURIComponent(id)}`, PipelineSchema, { signal }),
    staleTime: Number.POSITIVE_INFINITY,
    // WHY: a background refetch when the window regains focus would be ignored by the editor anyway.
    refetchOnWindowFocus: false,
  });

/**
 * The latest run (for resync after a lost connection).
 * @example await queryClient.fetchQuery(latestRunQuery(http, id))
 */
export const latestRunQuery = (http: HttpClient, id: string) =>
  queryOptions({
    queryKey: pipelineKeys.latestRun(id),
    queryFn: ({ signal }) => http.get(`/pipelines/${encodeURIComponent(id)}/run`, LatestRunSchema, { signal }),
    staleTime: 0,
  });

/** @example await createPipeline(http, { name: 'New', template: 'starter' }) */
export function createPipeline(http: HttpClient, body: CreatePipelineBody): Promise<Pipeline> {
  return http.post('/pipelines', body, PipelineSchema);
}

/** Versioned save. Throws ApiException with status 409 on a conflict. @example await savePipeline(http, id, body) */
export function savePipeline(http: HttpClient, id: string, body: SavePipelineBody): Promise<Pipeline> {
  return http.put(`/pipelines/${encodeURIComponent(id)}`, body, PipelineSchema);
}

/** Fetches the newest server copy (no cache), used to resolve a conflict. @example await fetchPipeline(http, id) */
export function fetchPipeline(http: HttpClient, id: string): Promise<Pipeline> {
  return http.get(`/pipelines/${encodeURIComponent(id)}`, PipelineSchema);
}

/** Starts a run (202). Progress arrives on the WebSocket. @example await startPipelineRun(http, id) */
export function startPipelineRun(http: HttpClient, id: string): Promise<RunStarted> {
  return http.post(`/pipelines/${encodeURIComponent(id)}/run`, undefined, RunStartedSchema);
}

/** Demo helper: the mock pretends a teammate saved, to show the conflict flow. @example await simulateTeammateEdit(http, id) */
export function simulateTeammateEdit(http: HttpClient, id: string): Promise<Pipeline> {
  return http.post(`/pipelines/${encodeURIComponent(id)}/simulate-edit`, undefined, PipelineSchema);
}


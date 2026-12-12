/**
 * WHAT   The `Pipeline` entity and every request/response/event shape of the pipelines API, as zod schemas.
 * WHY    The browser and the mock server must agree on the shape of a pipeline, a save request,
 *        a run and the live run events. One schema serves both sides, and data from the network
 *        is only trusted after it passes the schema.
 * TOPIC  zod schemas as the single source of types; discriminated unions; optimistic
 *        concurrency with a `version` number.
 * HOW    A pipeline is a graph: `nodes` (kind, label, position, config) and `edges` (from one
 *        node's output port to another node's input port). `version` grows by one on every save.
 *        A save sends `baseVersion`: the version the editor started from. If the server has a
 *        newer version, it answers 409 Conflict instead of silently overwriting someone's work.
 *        Run progress arrives on the WebSocket topic `pipeline-run:<id>` as `RunEvent`s.
 * TRADE-OFF  `config` is `Record<string, unknown>` at this level, and each kind's schema checks
 *        it later. A union of 15 typed node shapes would be stricter but much heavier to write.
 * SAY IT "The version number turns 'last write wins' into a visible conflict the user can resolve."
 * SEE    packages/mock-server/src/pipelines/handlers.ts, apps/portal/src/features/pipelines/api.ts
 */
import { z } from 'zod';
import { PipelineIdSchema } from '../core/brand.ts';
import { NodeKindSchema } from './catalogue.ts';

export const XYPositionSchema = z.object({ x: z.number(), y: z.number() });
export type XYPosition = z.infer<typeof XYPositionSchema>;

/** One node on the canvas, in the server's shape (no React Flow fields like `selected`). */
export const PipelineNodeSchema = z.object({
  id: z.string().min(1).max(64),
  kind: NodeKindSchema,
  label: z.string().max(60),
  position: XYPositionSchema,
  /** Checked against the kind's own schema by `validatePipeline`. */
  config: z.record(z.string(), z.unknown()),
});
export type PipelineNode = z.infer<typeof PipelineNodeSchema>;

/** A connection from an output port to an input port. */
export const PipelineEdgeSchema = z.object({
  id: z.string().min(1).max(64),
  source: z.string().min(1),
  sourcePort: z.string().min(1),
  target: z.string().min(1),
  targetPort: z.string().min(1),
});
export type PipelineEdge = z.infer<typeof PipelineEdgeSchema>;

/** The editable part of a pipeline: what the canvas owns and what undo/redo changes. */
export const PipelineGraphSchema = z.object({
  name: z.string().min(1).max(80),
  nodes: z.array(PipelineNodeSchema),
  edges: z.array(PipelineEdgeSchema),
});
export type PipelineGraph = z.infer<typeof PipelineGraphSchema>;

/** A saved pipeline as the server returns it. */
export const PipelineSchema = PipelineGraphSchema.extend({
  id: PipelineIdSchema,
  version: z.number().int().min(1),
  updatedAt: z.iso.datetime(),
});
export type Pipeline = z.infer<typeof PipelineSchema>;

/** A row in the pipeline list. */
export const PipelineSummarySchema = z.object({
  id: PipelineIdSchema,
  name: z.string(),
  version: z.number().int(),
  updatedAt: z.iso.datetime(),
  nodeCount: z.number().int(),
  edgeCount: z.number().int(),
});
export type PipelineSummary = z.infer<typeof PipelineSummarySchema>;
export const PipelineSummaryListSchema = z.array(PipelineSummarySchema);

/** POST /api/pipelines body. */
export const CreatePipelineBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  template: z.enum(['blank', 'starter']).default('blank'),
  /** Starter only: the segment the last node writes to (from the segment -> pipeline link). */
  segmentName: z.string().trim().min(1).max(60).optional(),
});
export type CreatePipelineBody = z.input<typeof CreatePipelineBodySchema>;

/** PUT /api/pipelines/:id body: the new graph plus the version it was based on. */
export const SavePipelineBodySchema = PipelineGraphSchema.extend({
  baseVersion: z.number().int().min(1),
});
export type SavePipelineBody = z.infer<typeof SavePipelineBodySchema>;

/** The error `code` the server uses for 409 Conflict. */
export const VERSION_CONFLICT_CODE = 'version_conflict';

// --- Runs -----------------------------------------------------------------------------------

/** POST /api/pipelines/:id/run answer (202 Accepted: the run continues in the background). */
export const RunStartedSchema = z.object({
  runId: z.string(),
  pipelineId: z.string(),
  /** The WebSocket topic that carries this run's progress. */
  topic: z.string(),
});
export type RunStarted = z.infer<typeof RunStartedSchema>;

/**
 * Live run progress, one message per step. A discriminated union on `type`, so a `switch`
 * on `event.type` narrows the payload and `assertNever` catches a forgotten case.
 */
export const RunEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('run-started'), runId: z.string(), order: z.array(z.string()) }),
  z.object({ type: z.literal('node-started'), runId: z.string(), nodeId: z.string() }),
  z.object({
    type: z.literal('node-finished'),
    runId: z.string(),
    nodeId: z.string(),
    rowsIn: z.number().int(),
    rowsOut: z.number().int(),
    durationMs: z.number(),
  }),
  z.object({ type: z.literal('run-finished'), runId: z.string(), rowsDelivered: z.number().int() }),
  z.object({ type: z.literal('run-failed'), runId: z.string(), message: z.string() }),
]);
export type RunEvent = z.infer<typeof RunEventSchema>;

export const NodeRunStatusSchema = z.enum(['pending', 'running', 'done']);
export type NodeRunStatus = z.infer<typeof NodeRunStatusSchema>;

export const NodeRunStateSchema = z.object({
  status: NodeRunStatusSchema,
  rowsIn: z.number().int().nullable(),
  rowsOut: z.number().int().nullable(),
});
export type NodeRunState = z.infer<typeof NodeRunStateSchema>;

/** The state of the latest run; the client loads it to resync after a lost connection. */
export const RunStateSchema = z.object({
  runId: z.string(),
  status: z.enum(['running', 'succeeded', 'failed']),
  nodes: z.record(z.string(), NodeRunStateSchema),
  rowsDelivered: z.number().int().nullable(),
  message: z.string().nullable(),
});
export type RunState = z.infer<typeof RunStateSchema>;
/** GET /api/pipelines/:id/run answers the latest run, or null when the pipeline never ran. */
export const LatestRunSchema = RunStateSchema.nullable();

/**
 * The topic name for a pipeline's run progress.
 * @example pipelineRunTopic('pip_1'); // 'pipeline-run:pip_1'
 */
export function pipelineRunTopic(pipelineId: string): string {
  return `pipeline-run:${pipelineId}`;
}

/**
 * Applies one run event to a run state (a pure reducer, used by the server and the client).
 * WHY share it: both sides must agree on what "node done" means, so the logic lives once.
 * @example
 * state = reduceRunEvent(state, { type: 'node-started', runId: 'r1', nodeId: 'n1' });
 */
export function reduceRunEvent(state: RunState | null, event: RunEvent): RunState | null {
  switch (event.type) {
    case 'run-started':
      return {
        runId: event.runId,
        status: 'running',
        nodes: Object.fromEntries(event.order.map((id) => [id, { status: 'pending', rowsIn: null, rowsOut: null }])),
        rowsDelivered: null,
        message: null,
      };
    case 'node-started':
      if (state?.runId !== event.runId) return state;
      return {
        ...state,
        nodes: { ...state.nodes, [event.nodeId]: { status: 'running', rowsIn: null, rowsOut: null } },
      };
    case 'node-finished':
      if (state?.runId !== event.runId) return state;
      return {
        ...state,
        nodes: { ...state.nodes, [event.nodeId]: { status: 'done', rowsIn: event.rowsIn, rowsOut: event.rowsOut } },
      };
    case 'run-finished':
      if (state?.runId !== event.runId) return state;
      return { ...state, status: 'succeeded', rowsDelivered: event.rowsDelivered };
    case 'run-failed':
      if (state?.runId !== event.runId) return state;
      return { ...state, status: 'failed', message: event.message };
  }
}

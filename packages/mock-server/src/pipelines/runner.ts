/**
 * WHAT   The fake pipeline runner: plays a run plan step by step and pushes progress over the WebSocket.
 * WHY    A real pipeline run is long and happens on a server. The canvas must show live progress
 *        that arrives on its own, not as an answer to a request. This module plays that server.
 * TOPIC  Real-time push (pub/sub over a WebSocket topic); "202 Accepted" for long jobs;
 *        snapshot + events for resync.
 * HOW    `startRun` plans the run with the domain `simulateRun`, answers at once with a run id,
 *        then uses timers to `publish` `run-started`, `node-started`, `node-finished` and
 *        `run-finished` on `pipeline-run:<id>`. It also keeps the latest `RunState` (built with
 *        the shared `reduceRunEvent`), so a client that lost its connection can fetch it.
 *        `RUN_TIMING.stepScale` lets tests run fast.
 * TRADE-OFF  Timers in the page stop when the tab is closed, so a run never outlives the tab.
 *        A real runner is a server job queue; the client contract (202 + topic) stays the same.
 * SAY IT "Long work answers 202 with a job id, then streams progress on a topic the client already subscribed to."
 * SEE    packages/domain/src/pipelines/simulate.ts, apps/portal/src/features/pipelines/hooks/usePipelineRun.ts
 */
import {
  hashString,
  pipelineRunTopic,
  reduceRunEvent,
  simulateRun,
  type Pipeline,
  type RunEvent,
  type RunState,
} from '@atlas/domain/pipelines';
import { nanoid } from 'nanoid';
import { publish } from '../realtime/simulator.ts';

/** Timing knobs. Tests set `stepScale` to 0 for instant runs. */
export const RUN_TIMING = { startDelayMs: 300, stepScale: 1 };

const latest = new Map<string, RunState | null>();
const timers = new Set<ReturnType<typeof setTimeout>>();

function emit(pipelineId: string, event: RunEvent): void {
  latest.set(pipelineId, reduceRunEvent(latest.get(pipelineId) ?? null, event));
  publish(pipelineRunTopic(pipelineId), event);
}

function later(ms: number, fn: () => void): void {
  const timer = setTimeout(() => {
    timers.delete(timer);
    fn();
  }, ms);
  timers.add(timer);
}

/**
 * Starts a fake run and returns its id at once. Progress follows on the topic.
 * @example
 * const runId = startRun(pipeline);
 */
export function startRun(pipeline: Pipeline): string {
  const runId = `run_${nanoid(8)}`;
  const plan = simulateRun(pipeline, hashString(`${pipeline.id}:${pipeline.version}`));
  // Mark the run as busy at once, so a double click cannot start two runs.
  latest.set(pipeline.id, { runId, status: 'running', nodes: {}, rowsDelivered: null, message: null });
  // WHY a start delay: the client subscribes to the topic before it calls /run, but the
  // subscribe message may still be in flight. A short wait avoids losing the first event.
  let at = RUN_TIMING.startDelayMs * RUN_TIMING.stepScale;
  if (!plan.ok) {
    later(at, () => {
      emit(pipeline.id, { type: 'run-started', runId, order: [] });
      emit(pipeline.id, { type: 'run-failed', runId, message: 'The pipeline has a cycle.' });
    });
    return runId;
  }
  later(at, () => {
    emit(pipeline.id, { type: 'run-started', runId, order: [...plan.value.order] });
  });
  for (const step of plan.value.steps) {
    at += 50 * RUN_TIMING.stepScale;
    later(at, () => {
      emit(pipeline.id, { type: 'node-started', runId, nodeId: step.nodeId });
    });
    at += step.durationMs * RUN_TIMING.stepScale;
    later(at, () => {
      emit(pipeline.id, { type: 'node-finished', runId, ...step });
    });
  }
  later(at + 50 * RUN_TIMING.stepScale, () => {
    emit(pipeline.id, { type: 'run-finished', runId, rowsDelivered: plan.value.rowsDelivered });
  });
  return runId;
}

/** The latest run of a pipeline, or null. @example getLatestRun('pip_1')?.status */
export function getLatestRun(pipelineId: string): RunState | null {
  return latest.get(pipelineId) ?? null;
}

/** Is a run still going? @example if (isRunning(id)) return 409 */
export function isRunning(pipelineId: string): boolean {
  return getLatestRun(pipelineId)?.status === 'running';
}

/** Stops every timer and forgets runs (tests). @example resetRuns() */
export function resetRuns(): void {
  for (const timer of timers) clearTimeout(timer);
  timers.clear();
  latest.clear();
}

/**
 * WHAT   The mock server's pipeline table: create, read, list and versioned update.
 * WHY    The canvas saves and reloads pipelines, and the e2e test reloads the page, so saved
 *        pipelines must outlive a reload. Saves must also detect conflicts like a real database.
 * TOPIC  Optimistic concurrency control (compare-and-set on a version number); mock persistence.
 * HOW    Pipelines live in a Map, seeded from the domain templates, and are written to
 *        localStorage after every change (only in a browser; Node tests stay in memory).
 *        `updatePipeline(id, body)` is a compare-and-set: it succeeds only when
 *        `body.baseVersion` equals the stored version, then increments the version.
 * TRADE-OFF  localStorage is per browser, so two people never really share a pipeline here.
 *        A real server would use a database row with a version column (or an ETag + If-Match).
 * SAY IT "A save carries the version it was based on; if the server moved on, it answers 409 instead of overwriting."
 * SEE    packages/mock-server/src/pipelines/handlers.ts
 */
import {
  PipelineSchema,
  seedGraphs,
  starterGraph,
  type Pipeline,
  type PipelineGraph,
  type PipelineSummary,
  type SavePipelineBody,
} from '@atlas/domain/pipelines';
import { makePipelineId, type PipelineId } from '@atlas/domain';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { REFERENCE_DATE } from '../db/seed.ts';

const STORAGE_KEY = 'atlas.mock-pipelines';

/** localStorage in a browser, undefined in Node (same rule as the flags store). */
function browserStorage(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

function seed(): Map<string, Pipeline> {
  const pipelines = new Map<string, Pipeline>();
  seedGraphs().forEach((graph, index) => {
    const id = makePipelineId(`pip_seed${index + 1}`);
    pipelines.set(id, { id, version: 1, updatedAt: REFERENCE_DATE.toISOString(), ...graph });
  });
  return pipelines;
}

function load(): Map<string, Pipeline> {
  try {
    const raw = browserStorage()?.getItem(STORAGE_KEY);
    if (raw) {
      // Stored data is also untrusted: an older app version may have written another shape.
      const parsed = z.array(PipelineSchema).safeParse(JSON.parse(raw));
      if (parsed.success) return new Map(parsed.data.map((p) => [p.id, p]));
    }
  } catch {
    // Broken storage: fall back to the seed.
  }
  return seed();
}

let pipelines = load();

function persist(): void {
  try {
    browserStorage()?.setItem(STORAGE_KEY, JSON.stringify([...pipelines.values()]));
  } catch {
    // Storage full or blocked: the data still lives in memory for this page.
  }
}

/** Newest first. @example listPipelines()[0]?.name */
export function listPipelines(): PipelineSummary[] {
  return [...pipelines.values()]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(({ id, name, version, updatedAt, nodes, edges }) => ({
      id,
      name,
      version,
      updatedAt,
      nodeCount: nodes.length,
      edgeCount: edges.length,
    }));
}

/** @example getPipeline('pip_seed1') */
export function getPipeline(id: string): Pipeline | undefined {
  return pipelines.get(id);
}

/**
 * Creates a pipeline from a template.
 * @example createPipeline('My pipeline', 'starter')
 */
export function createPipeline(name: string, template: 'blank' | 'starter', segmentName?: string): Pipeline {
  const id: PipelineId = makePipelineId(`pip_${nanoid(8)}`);
  const graph: PipelineGraph =
    template === 'starter' ? starterGraph(name, segmentName) : { name, nodes: [], edges: [] };
  const pipeline: Pipeline = { id, version: 1, updatedAt: new Date().toISOString(), ...graph };
  pipelines.set(id, pipeline);
  persist();
  return pipeline;
}

export type UpdateResult =
  | { readonly kind: 'ok'; readonly pipeline: Pipeline }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'conflict'; readonly current: Pipeline };

/**
 * Compare-and-set update: only succeeds when `baseVersion` is the current version.
 * @example
 * const result = updatePipeline('pip_1', { ...graph, baseVersion: 3 });
 */
export function updatePipeline(id: string, body: SavePipelineBody): UpdateResult {
  const current = pipelines.get(id);
  if (!current) return { kind: 'not-found' };
  if (current.version !== body.baseVersion) return { kind: 'conflict', current };
  const next: Pipeline = {
    ...current,
    name: body.name,
    nodes: body.nodes,
    edges: body.edges,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  };
  pipelines.set(id, next);
  persist();
  return { kind: 'ok', pipeline: next };
}

/**
 * Pretends a teammate saved a change, so the reader can see the conflict flow.
 * @example simulateTeammateEdit('pip_seed1')
 */
export function simulateTeammateEdit(id: string): Pipeline | undefined {
  const current = pipelines.get(id);
  if (!current) return undefined;
  const next: Pipeline = {
    ...current,
    name: current.name.endsWith(' (edited by Layla)') ? current.name : `${current.name} (edited by Layla)`,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  };
  pipelines.set(id, next);
  persist();
  return next;
}

/** Back to the seed data (tests). @example resetPipelines() */
export function resetPipelines(): void {
  pipelines = seed();
  browserStorage()?.removeItem(STORAGE_KEY);
}

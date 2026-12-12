/**
 * WHAT   `simulateRun`: a fake but repeatable run plan, with row counts and a duration for each node.
 * WHY    There is no real data engine. The mock server still needs believable numbers to stream
 *        to the canvas ("Filter: 24,100 in, 11,800 out"), and tests need the same numbers every time.
 * TOPIC  Topological order (a node runs after everything that feeds it); seeded random numbers.
 * HOW    1. Order the nodes with `topologicalSort` (Kahn's algorithm). A cycle means "cannot run".
 *        2. Walk that order. Sources invent rows; every other node sums its inputs and applies
 *           its kind's `estimateRows`. Destinations add to `rowsDelivered`.
 *        3. A small seeded generator (mulberry32) makes the noise repeatable for one pipeline.
 * TRADE-OFF  The numbers mean nothing real. We could replay recorded runs instead, but a
 *        formula per kind keeps every new pipeline runnable with zero data files.
 * SAY IT "A DAG runs in topological order, so each step only starts when its inputs are done."
 * SEE    packages/mock-server/src/pipelines/runner.ts, packages/domain/src/graph/graph.ts
 */
import { err, ok, type Result } from '../core/result.ts';
import { buildAdjacency, topologicalSort } from '../graph/graph.ts';
import { nodeCatalogue, type NodeCatalogue } from './catalogue.ts';
import type { GraphLike } from './validate.ts';

export interface RunStep {
  readonly nodeId: string;
  readonly rowsIn: number;
  readonly rowsOut: number;
  /** How long the fake step "takes", in ms. */
  readonly durationMs: number;
}

export interface RunPlan {
  /** Node ids in the order they run. */
  readonly order: readonly string[];
  readonly steps: readonly RunStep[];
  /** Rows that reached destinations. */
  readonly rowsDelivered: number;
}

/**
 * A tiny seeded random generator (mulberry32). Same seed, same sequence.
 * @example const random = seededRandom(42); random(); // 0.6011...
 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A stable 32-bit hash of a string (FNV-1a), to turn an id into a seed.
 * @example hashString('pip_1'); // always the same number
 */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Plans a fake run of the pipeline.
 * @example
 * const plan = simulateRun(graph, 7);
 * if (plan.ok) plan.value.steps.forEach((s) => console.log(s.nodeId, s.rowsOut));
 */
export function simulateRun(
  graph: GraphLike,
  seed: number,
  catalogue: NodeCatalogue = nodeCatalogue,
): Result<RunPlan, { kind: 'cycle'; nodeIds: readonly string[] }> {
  const adjacency = buildAdjacency(
    graph.nodes.map((n) => n.id),
    graph.edges,
  );
  const order = topologicalSort(adjacency);
  if (!order.ok) return err({ kind: 'cycle', nodeIds: order.error.remaining });

  const random = seededRandom(seed);
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));
  const rowsOut = new Map<string, number>();
  const steps: RunStep[] = [];
  let rowsDelivered = 0;

  for (const id of order.value) {
    const node = nodesById.get(id);
    const spec = node ? catalogue.find(node.kind) : undefined;
    if (!node || !spec) continue;
    const inputs = graph.edges.filter((e) => e.target === id).map((e) => rowsOut.get(e.source) ?? 0);
    const rowsIn = inputs.reduce((total, n) => total + n, 0);
    const out = Math.max(0, spec.estimateRows(inputs, random));
    rowsOut.set(id, out);
    if (spec.category === 'destination') rowsDelivered += out;
    steps.push({ nodeId: id, rowsIn, rowsOut: out, durationMs: Math.round(250 + random() * 450) });
  }
  return ok({ order: order.value, steps, rowsDelivered });
}

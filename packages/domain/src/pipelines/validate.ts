/**
 * WHAT   Pipeline rules: `checkConnection` (may this one edge be added?) and `validatePipeline`
 *        (is the whole graph runnable?), plus `resolvePortTypes` for generic ports.
 * WHY    The canvas must refuse a wrong connection while the user drags (and say why), and the
 *        Run button must stay off while the pipeline is broken. The mock server runs the same
 *        checks, so the browser and the "back end" never disagree.
 * TOPIC  React Flow: connection validation (`isValidConnection`); graph algorithms (cycle check,
 *        topological order, path counting); discriminated unions for errors; `Result`.
 * HOW    `checkConnection` returns `Result<void, ConnectionRejection>`. Rejections have a
 *        `reason` the UI translates: same node, port type mismatch, input already used,
 *        duplicate edge, or a cycle (checked with `wouldCreateCycle` before the edge exists).
 *        `validatePipeline` returns a list of issues. Rules:
 *          1. no cycles;  2. port types match;  3. required inputs are connected;
 *          4. each node's settings pass its zod schema;  5. there is a destination;
 *          6. every node's data reaches a destination (no dead ends);
 *          7. a source reaches each destination by exactly one path (two paths = the same
 *             rows arrive twice; this is a warning, not an error).
 *        Generic ports (`inheritFrom`) get their type from what is plugged into their input.
 * TRADE-OFF  Every check walks the whole graph: O(nodes + edges) per call. That is fine for a
 *        hand-built pipeline (tens of nodes); a 10,000-node graph would need incremental checks.
 * SAY IT "Validate a connection before it exists, using the same pure function on the client and the server."
 * SEE    packages/domain/src/graph/graph.ts, apps/portal/src/features/pipelines/model/connection.ts,
 *        learn/react-flow/connection-validation
 */
import { err, ok, type Result } from '../core/result.ts';
import { buildAdjacency, topologicalSort, wouldCreateCycle } from '../graph/graph.ts';
import { nodeCatalogue, type NodeCatalogue } from './catalogue.ts';
import { isPortCompatible, type InputPortSpec, type NodeKindSpec, type PortType } from './node-kind.ts';
import type { PipelineEdge, PipelineGraph, PipelineNode } from './pipeline.ts';

/** A proposed edge (React Flow calls this a `Connection`). */
export interface ConnectionAttempt {
  readonly source: string;
  readonly sourcePort: string | null;
  readonly target: string;
  readonly targetPort: string | null;
}

/** Why a connection was refused. Each reason has its own data for the message. */
export type ConnectionRejection =
  | { readonly reason: 'same-node' }
  | { readonly reason: 'unknown-node' }
  | { readonly reason: 'unknown-port' }
  | { readonly reason: 'type-mismatch'; readonly from: PortType; readonly accepts: readonly PortType[] }
  | { readonly reason: 'input-occupied' }
  | { readonly reason: 'duplicate' }
  | { readonly reason: 'cycle' };

/** One problem found by `validatePipeline`. `nodeId` lets the UI focus the node. */
export type ValidationIssue =
  | { readonly code: 'empty-pipeline'; readonly severity: 'error' }
  | { readonly code: 'no-destination'; readonly severity: 'error' }
  | { readonly code: 'cycle'; readonly severity: 'error'; readonly nodeId: string; readonly nodeIds: readonly string[] }
  | { readonly code: 'dangling-edge'; readonly severity: 'error'; readonly edgeId: string }
  | {
      readonly code: 'type-mismatch';
      readonly severity: 'error';
      readonly nodeId: string;
      readonly edgeId: string;
      readonly from: PortType;
      readonly accepts: readonly PortType[];
    }
  | { readonly code: 'missing-input'; readonly severity: 'error'; readonly nodeId: string; readonly port: string }
  | { readonly code: 'too-many-inputs'; readonly severity: 'error'; readonly nodeId: string; readonly port: string }
  | {
      readonly code: 'invalid-config';
      readonly severity: 'error';
      readonly nodeId: string;
      readonly fields: readonly string[];
    }
  | { readonly code: 'dead-end'; readonly severity: 'error'; readonly nodeId: string }
  | {
      readonly code: 'duplicate-path';
      readonly severity: 'warning';
      readonly nodeId: string;
      readonly destinationId: string;
      readonly paths: number;
    };

export type ValidationCode = ValidationIssue['code'];

/** Minimal graph shape the checks need (the canvas passes its own nodes, mapped). */
export type GraphLike = Pick<PipelineGraph, 'nodes' | 'edges'>;

const portKey = (nodeId: string, portId: string) => `${nodeId}\u0000${portId}`;

/**
 * Works out the data type on every output port, following generic (`inheritFrom`) ports back
 * to what is plugged into them. `null` means "unknown yet" (nothing connected upstream).
 * @example
 * const types = resolvePortTypes(graph);
 * types.get(outputKey('filter-1', 'out')); // 'events'
 */
export function resolvePortTypes(
  graph: GraphLike,
  catalogue: NodeCatalogue = nodeCatalogue,
): Map<string, PortType | null> {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const resolved = new Map<string, PortType | null>();
  const visiting = new Set<string>();

  const outputType = (nodeId: string, portId: string): PortType | null => {
    const key = portKey(nodeId, portId);
    const known = resolved.get(key);
    if (known !== undefined) return known;
    // PITFALL: a cycle of generic ports would recurse forever; treat it as unknown.
    if (visiting.has(key)) return null;
    visiting.add(key);
    const node = nodesById.get(nodeId);
    const port = node ? catalogue.find(node.kind)?.outputs.find((p) => p.id === portId) : undefined;
    let type: PortType | null = null;
    if (port) {
      if (typeof port.type === 'string') {
        type = port.type;
      } else {
        const inputId = port.type.inheritFrom;
        const incoming = graph.edges.find((e) => e.target === nodeId && e.targetPort === inputId);
        type = incoming ? outputType(incoming.source, incoming.sourcePort) : null;
      }
    }
    visiting.delete(key);
    resolved.set(key, type);
    return type;
  };

  for (const node of graph.nodes) {
    for (const port of catalogue.find(node.kind)?.outputs ?? []) outputType(node.id, port.id);
  }
  return resolved;
}

/**
 * The key used by `resolvePortTypes` for one output port.
 * @example types.get(outputKey('n1', 'out'))
 */
export function outputKey(nodeId: string, portId: string): string {
  return portKey(nodeId, portId);
}

function findInput(spec: NodeKindSpec | undefined, portId: string | null): InputPortSpec | undefined {
  if (!spec) return undefined;
  // A node with one input may be targeted without a handle id.
  return portId === null
    ? spec.inputs.length === 1
      ? spec.inputs[0]
      : undefined
    : spec.inputs.find((p) => p.id === portId);
}

/**
 * Decides whether one new edge may be added. Used by React Flow's `isValidConnection`
 * while the user drags, and again by `onConnect` and the keyboard "Connect" form.
 * @example
 * const r = checkConnection(graph, { source: 'a', sourcePort: 'out', target: 'b', targetPort: 'in' });
 * if (!r.ok) showMessage(r.error.reason);
 */
export function checkConnection(
  graph: GraphLike,
  attempt: ConnectionAttempt,
  catalogue: NodeCatalogue = nodeCatalogue,
): Result<void, ConnectionRejection> {
  if (attempt.source === attempt.target) return err({ reason: 'same-node' });
  const source = graph.nodes.find((n) => n.id === attempt.source);
  const target = graph.nodes.find((n) => n.id === attempt.target);
  if (!source || !target) return err({ reason: 'unknown-node' });

  const sourceSpec = catalogue.find(source.kind);
  const outputs = sourceSpec?.outputs ?? [];
  const output =
    attempt.sourcePort === null
      ? outputs.length === 1
        ? outputs[0]
        : undefined
      : outputs.find((p) => p.id === attempt.sourcePort);
  const input = findInput(catalogue.find(target.kind), attempt.targetPort);
  if (!output || !input) return err({ reason: 'unknown-port' });

  // A generic output with nothing upstream has no type yet; let it connect and validate later.
  const fromType = resolvePortTypes(graph, catalogue).get(portKey(source.id, output.id)) ?? null;
  if (fromType !== null && !isPortCompatible(fromType, input.accepts)) {
    return err({ reason: 'type-mismatch', from: fromType, accepts: input.accepts });
  }

  const sameEdge = graph.edges.some(
    (e) => e.source === source.id && e.sourcePort === output.id && e.target === target.id && e.targetPort === input.id,
  );
  if (sameEdge) return err({ reason: 'duplicate' });
  if (!input.multiple && graph.edges.some((e) => e.target === target.id && e.targetPort === input.id)) {
    return err({ reason: 'input-occupied' });
  }

  const adjacency = buildAdjacency(
    graph.nodes.map((n) => n.id),
    graph.edges,
  );
  if (wouldCreateCycle(adjacency, source.id, target.id)) return err({ reason: 'cycle' });
  return ok(undefined);
}

/**
 * Checks the whole pipeline and lists every problem, errors first.
 * @example
 * const issues = validatePipeline(graph);
 * const canRun = !issues.some((i) => i.severity === 'error');
 */
export function validatePipeline(graph: GraphLike, catalogue: NodeCatalogue = nodeCatalogue): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (graph.nodes.length === 0) return [{ code: 'empty-pipeline', severity: 'error' }];

  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const validEdges: PipelineEdge[] = [];
  for (const edge of graph.edges) {
    if (nodesById.has(edge.source) && nodesById.has(edge.target)) validEdges.push(edge);
    else issues.push({ code: 'dangling-edge', severity: 'error', edgeId: edge.id });
  }

  // 1. Cycles.
  const adjacency = buildAdjacency(
    graph.nodes.map((n) => n.id),
    validEdges,
  );
  const order = topologicalSort(adjacency);
  if (!order.ok) {
    const [first] = order.error.remaining;
    if (first !== undefined)
      issues.push({ code: 'cycle', severity: 'error', nodeId: first, nodeIds: order.error.remaining });
  }

  // 2-4. Per-node checks: port types, inputs, settings.
  const types = resolvePortTypes({ nodes: graph.nodes, edges: validEdges }, catalogue);
  for (const node of graph.nodes) {
    const spec = catalogue.find(node.kind);
    if (!spec) continue;
    for (const input of spec.inputs) {
      const incoming = validEdges.filter((e) => e.target === node.id && e.targetPort === input.id);
      if (input.required && incoming.length === 0) {
        issues.push({ code: 'missing-input', severity: 'error', nodeId: node.id, port: input.id });
      }
      if (!input.multiple && incoming.length > 1) {
        issues.push({ code: 'too-many-inputs', severity: 'error', nodeId: node.id, port: input.id });
      }
      for (const edge of incoming) {
        const from = types.get(portKey(edge.source, edge.sourcePort)) ?? null;
        if (from !== null && !isPortCompatible(from, input.accepts)) {
          issues.push({
            code: 'type-mismatch',
            severity: 'error',
            nodeId: node.id,
            edgeId: edge.id,
            from,
            accepts: input.accepts,
          });
        }
      }
    }
    const config = spec.configSchema.safeParse(node.config);
    if (!config.success) {
      const fields = [...new Set(config.error.issues.map((issue) => String(issue.path[0] ?? '')))];
      issues.push({ code: 'invalid-config', severity: 'error', nodeId: node.id, fields });
    }
  }

  // 5-7. Reaching destinations. Path counting needs an order, so it runs only without cycles.
  const destinations = graph.nodes.filter((n) => catalogue.find(n.kind)?.category === 'destination');
  if (destinations.length === 0) {
    issues.push({ code: 'no-destination', severity: 'error' });
  } else if (order.ok) {
    issues.push(...checkRoutes(graph.nodes, validEdges, order.value, catalogue));
  }

  return issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
}

/**
 * Counts paths from every node to every destination, walking the topological order backwards:
 * routes(node) = sum of routes(child). Destinations start with one route to themselves.
 */
function checkRoutes(
  nodes: readonly PipelineNode[],
  edges: readonly PipelineEdge[],
  order: readonly string[],
  catalogue: NodeCatalogue,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const kindOf = new Map(nodes.map((n) => [n.id, catalogue.find(n.kind)?.category]));
  const routes = new Map<string, Map<string, number>>();

  for (const id of [...order].reverse()) {
    const counts = new Map<string, number>();
    if (kindOf.get(id) === 'destination') counts.set(id, 1);
    for (const edge of edges) {
      if (edge.source !== id) continue;
      for (const [destination, n] of routes.get(edge.target) ?? []) {
        counts.set(destination, (counts.get(destination) ?? 0) + n);
      }
    }
    routes.set(id, counts);
  }

  for (const node of nodes) {
    const category = kindOf.get(node.id);
    const counts = routes.get(node.id);
    if (category !== 'destination' && (!counts || counts.size === 0)) {
      issues.push({ code: 'dead-end', severity: 'error', nodeId: node.id });
    }
    if (category === 'source' && counts) {
      for (const [destinationId, paths] of counts) {
        if (paths > 1)
          issues.push({ code: 'duplicate-path', severity: 'warning', nodeId: node.id, destinationId, paths });
      }
    }
  }
  return issues;
}

/**
 * True when the issue list has no errors (warnings are allowed).
 * @example if (isRunnable(issues)) startRun();
 */
export function isRunnable(issues: readonly ValidationIssue[]): boolean {
  return !issues.some((issue) => issue.severity === 'error');
}

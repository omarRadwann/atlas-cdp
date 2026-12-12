/**
 * WHAT   Unit tests for the pipelines domain: catalogue, connection checks, validation, generic
 *        ports, run simulation, layered layout, file import/export and the run-event reducer.
 * WHY    These pure functions decide what the canvas allows and what the server accepts.
 *        A bug here lets a broken pipeline run, so every rule has a test.
 * TOPIC  Unit testing pure functions; table-style cases.
 */
import { describe, expect, it } from 'vitest';
import { defaultConfig, getNodeKindSpec, isNodeKind, NODE_KINDS, nodeCatalogue } from './catalogue.ts';
import { layeredLayout } from './layout.ts';
import { reduceRunEvent, type PipelineGraph } from './pipeline.ts';
import { parsePipelineFile, toPipelineFile } from './serialize.ts';
import { hashString, seededRandom, simulateRun } from './simulate.ts';
import { seedGraphs, starterGraph, templateEdge, templateNode } from './templates.ts';
import { checkConnection, isRunnable, outputKey, resolvePortTypes, validatePipeline } from './validate.ts';

const graph = (nodes: PipelineGraph['nodes'], edges: PipelineGraph['edges'] = []): PipelineGraph => ({
  name: 'Test',
  nodes,
  edges,
});

describe('catalogue', () => {
  it('has 4 sources, 6 transforms and 5 destinations, each with a full default config', () => {
    const categories = NODE_KINDS.map((kind) => getNodeKindSpec(kind).category);
    expect(categories.filter((c) => c === 'source')).toHaveLength(4);
    expect(categories.filter((c) => c === 'transform')).toHaveLength(6);
    expect(categories.filter((c) => c === 'destination')).toHaveLength(5);
    for (const kind of NODE_KINDS) {
      expect(getNodeKindSpec(kind).configSchema.safeParse(defaultConfig(kind)).success).toBe(true);
    }
    expect(isNodeKind('filter')).toBe(true);
    expect(isNodeKind('teleport')).toBe(false);
  });
});

describe('checkConnection', () => {
  const g = graph([
    templateNode('web', 'web-events', 'Web', 0, 0),
    templateNode('filter', 'filter', 'Filter', 0, 0),
    templateNode('id', 'identity-resolution', 'Identity', 0, 0),
    templateNode('seg', 'segment-store', 'Segment', 0, 0),
    templateNode('crm', 'crm-file', 'CRM', 0, 0),
  ]);

  it('accepts a compatible connection', () => {
    expect(checkConnection(g, { source: 'web', sourcePort: 'out', target: 'filter', targetPort: 'in' }).ok).toBe(true);
  });

  it.each([
    ['same node', { source: 'filter', sourcePort: 'out', target: 'filter', targetPort: 'in' }, 'same-node'],
    [
      'events into a profiles-only input',
      { source: 'web', sourcePort: 'out', target: 'seg', targetPort: 'in' },
      'type-mismatch',
    ],
    ['an unknown port', { source: 'web', sourcePort: 'nope', target: 'filter', targetPort: 'in' }, 'unknown-port'],
    ['an unknown node', { source: 'ghost', sourcePort: 'out', target: 'filter', targetPort: 'in' }, 'unknown-node'],
  ] as const)('rejects %s', (_label, attempt, reason) => {
    const result = checkConnection(g, attempt);
    expect(result.ok ? null : result.error.reason).toBe(reason);
  });

  it('rejects a second edge into a single input, a duplicate and a cycle', () => {
    const wired = graph(g.nodes, [templateEdge('web', 'filter'), templateEdge('filter', 'id')]);
    const occupied = checkConnection(wired, { source: 'crm', sourcePort: 'out', target: 'filter', targetPort: 'in' });
    expect(occupied.ok ? null : occupied.error.reason).toBe('input-occupied');
    // identity-resolution accepts many inputs, so the same edge again is a "duplicate", not "occupied".
    const dup = checkConnection(wired, { source: 'filter', sourcePort: 'out', target: 'id', targetPort: 'in' });
    expect(dup.ok ? null : dup.error.reason).toBe('duplicate');
    const loop = graph(
      [templateNode('a', 'deduplicate', 'A', 0, 0), templateNode('b', 'filter', 'B', 0, 0)],
      [templateEdge('a', 'b')],
    );
    const cycle = checkConnection(loop, { source: 'b', sourcePort: 'out', target: 'a', targetPort: 'in' });
    expect(cycle.ok ? null : cycle.error.reason).toBe('cycle');
  });

  it('resolves generic ports from what is plugged in upstream', () => {
    const wired = graph(g.nodes, [templateEdge('web', 'filter')]);
    expect(resolvePortTypes(wired).get(outputKey('filter', 'out'))).toBe('events');
    // filter now outputs events, so it may not feed a profiles-only segment store.
    const result = checkConnection(wired, { source: 'filter', sourcePort: 'out', target: 'seg', targetPort: 'in' });
    expect(result.ok ? null : result.error.reason).toBe('type-mismatch');
    // With nothing upstream, the type is unknown and the connection is allowed for now.
    expect(resolvePortTypes(g).get(outputKey('filter', 'out'))).toBeNull();
  });
});

describe('validatePipeline', () => {
  it('passes the starter template and every seed except the unfinished one', () => {
    expect(validatePipeline(starterGraph('Starter'))).toEqual([]);
    const [first, second, third] = seedGraphs();
    expect(first && isRunnable(validatePipeline(first))).toBe(true);
    expect(second && isRunnable(validatePipeline(second))).toBe(true);
    expect(third && isRunnable(validatePipeline(third))).toBe(false);
  });

  it('reports an empty pipeline and a missing destination', () => {
    expect(validatePipeline(graph([])).map((i) => i.code)).toEqual(['empty-pipeline']);
    const codes = validatePipeline(graph([templateNode('web', 'web-events', 'Web', 0, 0)])).map((i) => i.code);
    expect(codes).toContain('no-destination');
  });

  it('reports missing inputs, dead ends, bad settings and type mismatches with the node id', () => {
    const issues = validatePipeline(
      graph(
        [
          templateNode('web', 'web-events', 'Web', 0, 0),
          templateNode('agg', 'aggregate-window', 'Agg', 0, 0, { windowMinutes: 0 }),
          templateNode('seg', 'segment-store', 'Segment', 0, 0),
        ],
        // Forced bad edge (records into a profiles-only input) as if imported from a file.
        [templateEdge('web', 'agg'), templateEdge('agg', 'seg')],
      ),
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ code: 'invalid-config', nodeId: 'agg', fields: ['windowMinutes'] }),
    );
    expect(issues).toContainEqual(expect.objectContaining({ code: 'type-mismatch', nodeId: 'seg', from: 'records' }));

    const deadEnd = validatePipeline(
      graph([templateNode('web', 'web-events', 'Web', 0, 0), templateNode('seg', 'segment-store', 'Segment', 0, 0)]),
    );
    expect(deadEnd).toContainEqual(expect.objectContaining({ code: 'dead-end', nodeId: 'web' }));
    expect(deadEnd).toContainEqual(expect.objectContaining({ code: 'missing-input', nodeId: 'seg', port: 'in' }));
  });

  it('reports a cycle and warns (not errors) about two paths to the same destination', () => {
    const cyclic = validatePipeline(
      graph(
        [
          templateNode('a', 'filter', 'A', 0, 0),
          templateNode('b', 'deduplicate', 'B', 0, 0),
          templateNode('w', 'warehouse', 'W', 0, 0),
        ],
        [templateEdge('a', 'b'), templateEdge('b', 'a'), templateEdge('b', 'w')],
      ),
    );
    expect(cyclic.map((i) => i.code)).toContain('cycle');

    const diamond = validatePipeline(
      graph(
        [
          templateNode('web', 'web-events', 'Web', 0, 0),
          templateNode('f', 'filter', 'F', 0, 0),
          templateNode('d', 'deduplicate', 'D', 0, 0),
          templateNode('w', 'warehouse', 'W', 0, 0),
        ],
        [templateEdge('web', 'f'), templateEdge('web', 'd'), templateEdge('f', 'w'), templateEdge('d', 'w')],
      ),
    );
    expect(diamond).toEqual([
      { code: 'duplicate-path', severity: 'warning', nodeId: 'web', destinationId: 'w', paths: 2 },
    ]);
    expect(isRunnable(diamond)).toBe(true);
  });
});

describe('simulateRun', () => {
  it('runs nodes in topological order with repeatable row counts', () => {
    const starter = starterGraph('S');
    const a = simulateRun(starter, 1);
    const b = simulateRun(starter, 1);
    expect(a).toEqual(b);
    if (!a.ok) throw new Error('expected a plan');
    expect(a.value.order).toEqual(['n_web', 'n_filter', 'n_identity', 'n_segment']);
    const [web, filter] = a.value.steps;
    expect(filter?.rowsIn).toBe(web?.rowsOut);
    expect(filter?.rowsOut).toBeLessThan(filter?.rowsIn ?? 0);
    expect(a.value.rowsDelivered).toBe(a.value.steps.at(-1)?.rowsOut);
  });

  it('refuses a cyclic graph', () => {
    const result = simulateRun(graph([templateNode('a', 'filter', 'A', 0, 0)], [templateEdge('a', 'a')]), 1);
    expect(result.ok).toBe(false);
  });

  it('has a stable seeded generator', () => {
    const r1 = seededRandom(hashString('pip_1'));
    const r2 = seededRandom(hashString('pip_1'));
    expect([r1(), r1()]).toEqual([r2(), r2()]);
  });
});

describe('layeredLayout', () => {
  it('puts each node one column after its furthest parent', () => {
    const nodes = ['a', 'b', 'c', 'd'].map((id) => ({ id, width: 200, height: 80 }));
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'd' },
      { source: 'a', target: 'd' },
      { source: 'c', target: 'd' },
    ];
    const positions = layeredLayout.layout(nodes, edges, { direction: 'LR', nodeGap: 20, rankGap: 100 });
    expect(positions.get('a')?.x).toBe(0);
    expect(positions.get('c')?.x).toBe(0);
    expect(positions.get('b')?.x).toBe(300);
    expect(positions.get('d')?.x).toBe(600);
    // Two nodes in rank 0 are stacked, not on top of each other.
    expect(positions.get('a')?.y).not.toBe(positions.get('c')?.y);
  });
});

describe('pipeline files', () => {
  it('round-trips a graph', () => {
    const starter = starterGraph('Round trip');
    const result = parsePipelineFile(toPipelineFile(starter, new Date('2026-12-01T00:00:00Z')));
    expect(result).toEqual({ ok: true, value: starter });
  });

  it('lists problems for bad JSON, a wrong shape and broken references', () => {
    expect(parsePipelineFile('{nope')).toEqual({ ok: false, error: [{ code: 'not-json' }] });
    const wrongShape = parsePipelineFile(JSON.stringify({ format: 'something-else' }));
    expect(wrongShape.ok ? [] : wrongShape.error.map((p) => p.code)).toContain('schema');
    const starter = starterGraph('Broken');
    const broken = JSON.parse(toPipelineFile(starter, new Date())) as { edges: { target: string }[] };
    const firstEdge = broken.edges[0];
    if (firstEdge) firstEdge.target = 'ghost';
    const result = parsePipelineFile(JSON.stringify(broken), nodeCatalogue);
    expect(result.ok ? [] : result.error).toContainEqual(
      expect.objectContaining({ code: 'missing-node', nodeId: 'ghost' }),
    );
  });
});

describe('reduceRunEvent', () => {
  it('tracks a run from start to finish and ignores events of another run', () => {
    let state = reduceRunEvent(null, { type: 'run-started', runId: 'r1', order: ['a', 'b'] });
    state = reduceRunEvent(state, { type: 'node-started', runId: 'r1', nodeId: 'a' });
    expect(state?.nodes.a?.status).toBe('running');
    state = reduceRunEvent(state, {
      type: 'node-finished',
      runId: 'r1',
      nodeId: 'a',
      rowsIn: 0,
      rowsOut: 10,
      durationMs: 5,
    });
    state = reduceRunEvent(state, { type: 'node-started', runId: 'other', nodeId: 'b' });
    expect(state?.nodes.b?.status).toBe('pending');
    state = reduceRunEvent(state, { type: 'run-finished', runId: 'r1', rowsDelivered: 10 });
    expect(state).toMatchObject({
      status: 'succeeded',
      rowsDelivered: 10,
      nodes: { a: { status: 'done', rowsOut: 10 } },
    });
  });
});

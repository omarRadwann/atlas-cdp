/**
 * WHAT   Unit tests for the identity graph operations: BFS expansion, patches, merge and split.
 * WHY    Merge and split change who a customer "is". A bug here corrupts profiles, so every
 *        rule (and its undo) is pinned down by a test.
 * TOPIC  Unit testing pure functions; round-trip (apply then invert) property checks.
 * HOW    One tiny hand-built graph (two people sharing a tablet). Each operation is applied,
 *        then undone, and the result is compared with the start, ignoring order.
 * TRADE-OFF  Hand-built fixtures are small and readable, but they do not find rare shapes
 *        the way generated (property-based) graphs would.
 * SAY IT "Every graph change has an inverse, and the tests prove apply-then-undo is a no-op."
 * SEE    ./graph-ops.ts, packages/mock-server/src/identity-graph/identity-graph.test.ts
 */
import { describe, expect, it } from 'vitest';
import { makeCustomerId, makeIdentityNodeId } from '../core/brand.ts';
import {
  applyPatch,
  buildIdentityAdjacency,
  countBy,
  edgeKey,
  expandNeighbourhood,
  induceSubgraph,
  invertPatch,
  mergePersons,
  nodeTypeOf,
  splitPerson,
  unionGraphs,
} from './graph-ops.ts';
import {
  GraphSampleSchema,
  IdentityGraphSchema,
  type IdentifierNode,
  type IdentityEdge,
  type IdentityGraph,
  type PersonNode,
} from './schema.ts';

const id = makeIdentityNodeId;

function person(n: string): PersonNode {
  return { kind: 'person', id: id(`idn_person_${n}`), customerId: makeCustomerId(`cus_${n}`), name: `Person ${n}` };
}
function identifier(n: string, type: IdentifierNode['identifierType'] = 'email'): IdentifierNode {
  return {
    kind: 'identifier',
    id: id(`idn_${n}`),
    identifierType: type,
    value: n,
    firstSeenAt: '2026-01-01T00:00:00.000Z',
    shared: false,
  };
}
function link(p: PersonNode, i: IdentifierNode, confidence = 0.9): IdentityEdge {
  return { id: edgeKey(p.id, i.id), personId: p.id, identifierId: i.id, confidence, source: 'login' };
}

/** Two people who share a tablet: A - email, A - tablet, B - tablet, B - phone. */
function sampleGraph(): {
  graph: IdentityGraph;
  a: PersonNode;
  b: PersonNode;
  email: IdentifierNode;
  tablet: IdentifierNode;
  phone: IdentifierNode;
} {
  const a = person('a');
  const b = person('b');
  const email = identifier('email');
  const tablet = identifier('tablet', 'device');
  const phone = identifier('phone', 'phone');
  const graph = {
    nodes: [a, b, email, tablet, phone],
    edges: [link(a, email), link(a, tablet, 0.6), link(b, tablet, 0.7), link(b, phone)],
  };
  return { graph, a, b, email, tablet, phone };
}

/** Graph equality that ignores order. */
function normalise(graph: IdentityGraph) {
  return {
    nodes: graph.nodes.map((n) => JSON.stringify(n)).sort(),
    edges: graph.edges.map((e) => JSON.stringify(e)).sort(),
  };
}

describe('expandNeighbourhood (BFS)', () => {
  const { graph, a, b, email, tablet, phone } = sampleGraph();
  const adjacency = buildIdentityAdjacency(graph);
  const neighbours = (n: string) => adjacency.get(id(n)) ?? [];

  it('returns only the start at depth 0', () => {
    const result = expandNeighbourhood<string>(a.id, neighbours, { depth: 0 });
    expect([...result.depthOf]).toEqual([[a.id, 0]]);
    expect(result.truncated).toBe(false);
  });

  it('labels each node with its distance in hops', () => {
    const { depthOf } = expandNeighbourhood<string>(a.id, neighbours, { depth: 3 });
    expect(depthOf.get(email.id)).toBe(1);
    expect(depthOf.get(tablet.id)).toBe(1);
    expect(depthOf.get(b.id)).toBe(2);
    expect(depthOf.get(phone.id)).toBe(3);
  });

  it('stops at the depth limit', () => {
    const { depthOf } = expandNeighbourhood<string>(a.id, neighbours, { depth: 2 });
    expect(depthOf.has(phone.id)).toBe(false);
    expect(depthOf.size).toBe(4);
  });

  it('stops at the node limit, keeps the closest nodes, and says it was truncated', () => {
    const result = expandNeighbourhood<string>(a.id, neighbours, { depth: 5, maxNodes: 3 });
    expect(result.depthOf.size).toBe(3);
    expect(result.truncated).toBe(true);
    expect([...result.depthOf.values()].every((d) => d <= 1)).toBe(true);
  });

  it('handles cycles without looping forever', () => {
    const cyclic = (n: number) => [(n + 1) % 4, (n + 3) % 4];
    const { depthOf } = expandNeighbourhood(0, cyclic, { depth: 10 });
    expect(depthOf.size).toBe(4);
  });
});

describe('graph helpers', () => {
  it('induces a subgraph with edges only between kept nodes', () => {
    const { graph, a, email, tablet } = sampleGraph();
    const sub = induceSubgraph(graph, new Set([a.id, email.id]));
    expect(sub.nodes.map((n) => n.id)).toEqual([a.id, email.id]);
    expect(sub.edges).toHaveLength(1);
    expect(sub.edges[0]?.identifierId).not.toBe(tablet.id);
  });

  it('unions graphs, newer copy wins', () => {
    const { graph, a } = sampleGraph();
    const renamed = { ...a, name: 'Renamed' };
    const result = unionGraphs(graph, { nodes: [renamed], edges: [] });
    expect(result.nodes).toHaveLength(graph.nodes.length);
    expect(result.nodes.find((n) => n.id === a.id)).toEqual(renamed);
  });

  it('counts node types', () => {
    const { graph } = sampleGraph();
    const counts = countBy(graph.nodes, nodeTypeOf);
    expect(counts.get('person')).toBe(2);
    expect(counts.get('device')).toBe(1);
  });

  it('parses graphs and compact samples with the shared schemas', () => {
    const { graph } = sampleGraph();
    expect(IdentityGraphSchema.parse(JSON.parse(JSON.stringify(graph)))).toEqual(graph);
    expect(() => GraphSampleSchema.parse({ nodes: [], links: [[0, 1, 2]] })).toThrow();
  });
});

describe('patches', () => {
  it('applying a patch and then its inverse gives the original graph back', () => {
    const { graph, a, b } = sampleGraph();
    const plan = mergePersons(graph, a.id, b.id);
    if (!plan.ok) throw new Error('merge failed');
    const merged = applyPatch(graph, plan.value.patch);
    const restored = applyPatch(merged, invertPatch(plan.value.patch));
    expect(normalise(restored)).toEqual(normalise(graph));
  });

  it('never keeps an edge whose node was removed', () => {
    const { graph, b } = sampleGraph();
    const next = applyPatch(graph, { addNodes: [], removeNodes: [b], addEdges: [], removeEdges: [] });
    expect(next.edges.some((e) => e.personId === b.id)).toBe(false);
  });

  it('does not change the input graph (immutability)', () => {
    const { graph, a, b } = sampleGraph();
    const before = JSON.stringify(graph);
    const plan = mergePersons(graph, a.id, b.id);
    if (plan.ok) applyPatch(graph, plan.value.patch);
    expect(JSON.stringify(graph)).toBe(before);
  });
});

describe('mergePersons', () => {
  it('moves links to the kept person, keeps confidence, and removes the merged person', () => {
    const { graph, a, b, tablet, phone } = sampleGraph();
    const plan = mergePersons(graph, a.id, b.id);
    if (!plan.ok) throw new Error('merge failed');
    expect(plan.value.moved).toEqual([phone.id]);
    expect(plan.value.shared).toEqual([tablet.id]);
    const next = applyPatch(graph, plan.value.patch);
    expect(next.nodes.some((n) => n.id === b.id)).toBe(false);
    const movedEdge = next.edges.find((e) => e.identifierId === phone.id);
    expect(movedEdge).toMatchObject({ personId: a.id, confidence: 0.9, id: edgeKey(a.id, phone.id) });
    // The shared tablet keeps only the kept person's link (confidence 0.6).
    expect(next.edges.filter((e) => e.identifierId === tablet.id)).toEqual([link(a, tablet, 0.6)]);
  });

  it('refuses bad input with a typed error', () => {
    const { graph, a, email } = sampleGraph();
    expect(mergePersons(graph, a.id, a.id)).toEqual({ ok: false, error: { kind: 'same-person' } });
    expect(mergePersons(graph, a.id, email.id)).toEqual({ ok: false, error: { kind: 'not-a-person', id: email.id } });
    expect(mergePersons(graph, a.id, 'idn_missing')).toEqual({
      ok: false,
      error: { kind: 'not-found', id: 'idn_missing' },
    });
  });
});

describe('splitPerson', () => {
  it('moves the chosen identifiers to a new person, copying confidence and source', () => {
    const { graph, a, email } = sampleGraph();
    const target = person('c');
    const plan = splitPerson(graph, a.id, { move: [email.id], target });
    if (!plan.ok) throw new Error('split failed');
    const next = applyPatch(graph, plan.value.patch);
    expect(next.nodes).toContainEqual(target);
    expect(next.edges.find((e) => e.identifierId === email.id)).toMatchObject({ personId: target.id, confidence: 0.9 });
    expect(next.edges.some((e) => e.personId === a.id && e.identifierId === email.id)).toBe(false);
  });

  it('with keepShared, links the identifier to both people', () => {
    const { graph, a, tablet } = sampleGraph();
    const target = person('c');
    const plan = splitPerson(graph, a.id, { move: [], keepShared: [tablet.id], target });
    if (!plan.ok) throw new Error('split failed');
    const next = applyPatch(graph, plan.value.patch);
    const owners = next.edges.filter((e) => e.identifierId === tablet.id).map((e) => e.personId);
    expect(owners).toEqual(expect.arrayContaining([a.id, target.id]));
  });

  it('undoes a merge exactly when no confidences differ (merge then split back)', () => {
    const { graph, a, b } = sampleGraph();
    const merge = mergePersons(graph, a.id, b.id);
    if (!merge.ok) throw new Error('merge failed');
    const merged = applyPatch(graph, merge.value.patch);
    const split = splitPerson(merged, a.id, { move: merge.value.moved, keepShared: merge.value.shared, target: b });
    if (!split.ok) throw new Error('split failed');
    const back = applyPatch(merged, split.value.patch);
    // Only the shared tablet link differs: B gets A's confidence (0.6) instead of its own (0.7).
    const tabletLink = back.edges.find((e) => e.personId === b.id && e.identifierId.endsWith('tablet'));
    expect(tabletLink?.confidence).toBe(0.6);
    expect(back.nodes).toHaveLength(graph.nodes.length);
    expect(back.edges).toHaveLength(graph.edges.length);
  });

  it('refuses an empty selection, an unlinked identifier and an existing target', () => {
    const { graph, a, b, phone } = sampleGraph();
    expect(splitPerson(graph, a.id, { move: [], target: person('c') })).toEqual({
      ok: false,
      error: { kind: 'empty-selection' },
    });
    expect(splitPerson(graph, a.id, { move: [phone.id], target: person('c') })).toEqual({
      ok: false,
      error: { kind: 'not-linked', identifierId: phone.id },
    });
    expect(splitPerson(graph, a.id, { move: [phone.id], target: b })).toEqual({
      ok: false,
      error: { kind: 'already-exists', id: b.id },
    });
  });
});

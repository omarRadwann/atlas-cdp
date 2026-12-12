/**
 * WHAT   Tests for merge and split as undoable commands, and for the explorer store that
 *        holds the working copy and its history.
 * WHY    Undo must give back EXACTLY the graph we had, and each step must say which server
 *        call makes it real. Rollback must put the screen back when that call fails.
 * TOPIC  Command pattern; invertible patches; optimistic undo with rollback.
 * HOW    The domain's `mergePersons` / `splitPerson` build realistic server responses from a
 *        small graph, so no network is needed.
 * TRADE-OFF  These tests trust the domain helpers (tested in packages/domain); they test the
 *        wiring on top: labels, effects and history.
 * SAY IT "A command carries both the local change and the server call, in both directions."
 * SEE    ../commands.ts, ../store.ts, packages/domain/src/identity-graph/graph-ops.ts
 */
import { makeCustomerId, makeIdentityNodeId } from '@atlas/domain';
import {
  applyPatch,
  edgeKey,
  mergePersons,
  splitPerson,
  type IdentityGraph,
  type NeighbourhoodResponse,
  type PersonNode,
} from '@atlas/domain/identity-graph';
import { afterEach, describe, expect, it } from 'vitest';
import { mergeCommand, splitCommand } from '../commands.ts';
import { useExplorerStore } from '../store.ts';

const id = makeIdentityNodeId;
const A: PersonNode = {
  kind: 'person',
  id: id('idn_person_a'),
  customerId: makeCustomerId('cus_000001'),
  name: 'Aisha',
};
const B: PersonNode = {
  kind: 'person',
  id: id('idn_person_b'),
  customerId: makeCustomerId('cus_000002'),
  name: 'Omar',
};

function graph(): IdentityGraph {
  const base = { kind: 'identifier' as const, firstSeenAt: '2026-01-01T00:00:00.000Z', shared: false };
  const email = { ...base, id: id('idn_email'), identifierType: 'email' as const, value: 'a@example.test' };
  const tablet = { ...base, id: id('idn_tablet'), identifierType: 'device' as const, value: 'Tablet', shared: true };
  const phone = { ...base, id: id('idn_phone'), identifierType: 'phone' as const, value: '+20 1' };
  const edge = (p: PersonNode, i: { id: ReturnType<typeof id> }, confidence: number) => ({
    id: edgeKey(p.id, i.id),
    personId: p.id,
    identifierId: i.id,
    confidence,
    source: 'login' as const,
  });
  return {
    nodes: [A, B, email, tablet, phone],
    edges: [edge(A, email, 0.9), edge(A, tablet, 0.6), edge(B, tablet, 0.7), edge(B, phone, 0.8)],
  };
}

/** Order-free comparison of two graphs. */
function sorted(g: IdentityGraph) {
  return {
    nodes: g.nodes.map((n) => JSON.stringify(n)).sort(),
    edges: g.edges.map((e) => JSON.stringify(e)).sort(),
  };
}

function response(g: IdentityGraph): NeighbourhoodResponse {
  return { rootId: A.id, depth: 2, truncated: false, graph: g };
}

afterEach(() => {
  useExplorerStore.getState().reset();
});

describe('merge and split commands', () => {
  it('merge: forward is the merge call, backward is a split that restores the person', () => {
    const start = graph();
    const plan = mergePersons(start, A.id, B.id);
    if (!plan.ok) throw new Error('merge plan failed');
    const command = mergeCommand('Merge Omar into Aisha', { keepId: A.id, mergeId: B.id }, plan.value);

    const merged = command.apply({ graph: start, effect: null });
    expect(merged.effect).toEqual({ type: 'merge', body: { keepId: A.id, mergeId: B.id } });
    expect(merged.graph.nodes.some((n) => n.id === B.id)).toBe(false);

    const back = command.revert(merged);
    expect(back.effect?.type).toBe('split');
    if (back.effect?.type === 'split') expect(back.effect.body.target).toEqual(B);
    expect(sorted(back.graph)).toEqual(sorted(start));
  });

  it('split: redo re-creates the SAME new person id; undo merges it back', () => {
    const start = graph();
    const target: PersonNode = {
      kind: 'person',
      id: id('idn_person_new_1'),
      customerId: null,
      name: 'Split profile 1',
    };
    const plan = splitPerson(start, A.id, { move: [id('idn_email')], target });
    if (!plan.ok) throw new Error('split plan failed');
    const command = splitCommand(
      'Split 1',
      { personId: A.id, move: [id('idn_email')] },
      { patch: plan.value.patch, target },
    );

    const split = command.apply({ graph: start, effect: null });
    expect(split.effect).toEqual({ type: 'split', body: { personId: A.id, move: ['idn_email'], target } });
    expect(split.graph.nodes.some((n) => n.id === target.id)).toBe(true);

    const back = command.revert(split);
    expect(back.effect).toEqual({ type: 'merge', body: { keepId: A.id, mergeId: target.id } });
    expect(sorted(back.graph)).toEqual(sorted(start));
  });

  it('refuses a merge response that does not remove the merged person', () => {
    const empty = { patch: { addNodes: [], removeNodes: [], addEdges: [], removeEdges: [] }, moved: [], shared: [] };
    expect(() => mergeCommand('x', { keepId: A.id, mergeId: B.id }, empty)).toThrow();
  });
});

describe('explorer store', () => {
  function commitMerge() {
    const state = useExplorerStore.getState();
    const plan = mergePersons(state.doc.graph, A.id, B.id);
    if (!plan.ok) throw new Error('merge plan failed');
    state.commit(mergeCommand('Merge Omar into Aisha', { keepId: A.id, mergeId: B.id }, plan.value));
  }

  it('load copies the response in and ignores the same response twice', () => {
    const first = response(graph());
    useExplorerStore.getState().load(first);
    commitMerge();
    useExplorerStore.getState().load(first); // same object: keep the edits
    expect(useExplorerStore.getState().canUndo).toBe(true);
    useExplorerStore.getState().load(response(graph())); // new data: new working copy
    expect(useExplorerStore.getState().canUndo).toBe(false);
  });

  it('undo and redo move through history and return the server call to make', () => {
    const start = graph();
    useExplorerStore.getState().load(response(start));
    commitMerge();
    expect(useExplorerStore.getState().undoLabel).toBe('Merge Omar into Aisha');

    const undoEffect = useExplorerStore.getState().undo();
    expect(undoEffect?.type).toBe('split');
    expect(sorted(useExplorerStore.getState().doc.graph)).toEqual(sorted(start));
    expect(useExplorerStore.getState()).toMatchObject({
      canUndo: false,
      canRedo: true,
      redoLabel: 'Merge Omar into Aisha',
    });

    const redoEffect = useExplorerStore.getState().redo();
    expect(redoEffect?.type).toBe('merge');
    expect(useExplorerStore.getState()).toMatchObject({ canUndo: true, canRedo: false, redoLabel: null });
  });

  it('rollback puts the graph back when the server refuses an undo', () => {
    useExplorerStore.getState().load(response(graph()));
    commitMerge();
    const mergedGraph = useExplorerStore.getState().doc.graph;
    useExplorerStore.getState().undo();
    useExplorerStore.getState().rollback('undo');
    expect(sorted(useExplorerStore.getState().doc.graph)).toEqual(sorted(mergedGraph));
    expect(useExplorerStore.getState()).toMatchObject({ canUndo: true, canRedo: false });
  });

  it('addGraph merges expanded neighbours into the working copy', () => {
    const start = graph();
    useExplorerStore.getState().load(response({ nodes: start.nodes.slice(0, 1), edges: [] }));
    useExplorerStore.getState().addGraph(start);
    expect(useExplorerStore.getState().doc.graph.nodes).toHaveLength(start.nodes.length);
  });

  it('undo with nothing to undo returns null', () => {
    expect(useExplorerStore.getState().undo()).toBeNull();
    expect(useExplorerStore.getState().redo()).toBeNull();
  });

  it('applyPatch and the stored graph agree (sanity check of the fixture)', () => {
    const start = graph();
    const plan = mergePersons(start, A.id, B.id);
    if (!plan.ok) throw new Error('merge plan failed');
    useExplorerStore.getState().load(response(start));
    commitMerge();
    expect(sorted(useExplorerStore.getState().doc.graph)).toEqual(sorted(applyPatch(start, plan.value.patch)));
  });
});

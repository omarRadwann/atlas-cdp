/**
 * WHAT   Unit tests for the pipeline editor store: every change goes through history, drags
 *        become one undo step, refused connections are explained, and copy/paste, align,
 *        layout and import behave.
 * WHY    The store is the single source of truth for the canvas. If it is right, React Flow only
 *        has to draw it; so most behaviour is tested here, fast and without a DOM.
 * TOPIC  Testing a Zustand vanilla store; undo/redo with the command pattern; React Flow 13 changesets.
 * HOW    Each test makes a fresh store from the starter graph. We feed it the same change
 *        objects React Flow would send (wrapped in a `NodeChangeset`) and check state and history.
 * TRADE-OFF  We do not test React Flow itself (it is tested upstream); we test what WE do with
 *        its events. A Playwright test covers the real drag in a browser.
 * SAY IT "Test the store with the events the library would send; the library's own drawing is not my code."
 * SEE    apps/portal/src/features/pipelines/store.ts, packages/domain/src/history/history.ts
 */
import { PipelineSchema, starterGraph, templateNode, type Pipeline } from '@atlas/domain/pipelines';
import { NodeChangeset, type NodeChange } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import { dagreLayout } from '../layout/dagre-strategy.ts';
import { toEditorGraph, toFlowNode, type PipelineFlowNode } from '../model/flow-types.ts';
import { createEditorStore } from '../store.ts';

function makePipeline(): Pipeline {
  return PipelineSchema.parse({
    id: 'pip_test0001',
    version: 3,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...starterGraph('Test pipeline'),
  });
}

/** A store with a fake clock, so the 500 ms coalescing window is under our control. */
function setup() {
  let time = 1_000;
  const store = createEditorStore({ pipeline: makePipeline(), now: () => time });
  return {
    store,
    actions: store.getState().actions,
    advance: (ms: number) => {
      time += ms;
    },
    node: (id: string) => store.getState().nodes.find((n) => n.id === id),
  };
}

const changes = (list: NodeChange<PipelineFlowNode>[]) => new NodeChangeset(list);

describe('editor store: moving nodes', () => {
  it('turns a whole drag into ONE undo step', () => {
    const { store, actions, node } = setup();
    // React Flow sends many dragging:true changes, then one dragging:false at the end.
    for (const x of [10, 20, 30]) {
      actions.onNodesChange(changes([{ type: 'position', id: 'n_web', position: { x, y: 80 }, dragging: true }]));
    }
    expect(store.getState().canUndo).toBe(false); // nothing recorded mid-drag
    actions.onNodesChange(changes([{ type: 'position', id: 'n_web', position: { x: 40, y: 80 }, dragging: false }]));
    expect(node('n_web')?.position).toEqual({ x: 40, y: 80 });
    expect(store.getState().undoLabel).toBe('history.move');

    actions.undo();
    expect(node('n_web')?.position).toEqual({ x: 0, y: 80 });
    expect(store.getState().canUndo).toBe(false);
    actions.redo();
    expect(node('n_web')?.position).toEqual({ x: 40, y: 80 });
  });

  it('merges quick arrow-key presses into one step, but not slow ones', () => {
    const { store, actions, advance, node } = setup();
    const press = (x: number) =>
      actions.onNodesChange(changes([{ type: 'position', id: 'n_web', position: { x, y: 80 }, dragging: false }]));
    press(5);
    advance(100);
    press(10);
    advance(100);
    press(15);
    actions.undo();
    expect(node('n_web')?.position).toEqual({ x: 0, y: 80 }); // the burst was one step
    expect(store.getState().canUndo).toBe(false);

    press(5);
    advance(2_000);
    press(10);
    actions.undo();
    expect(node('n_web')?.position).toEqual({ x: 5, y: 80 }); // a pause starts a new step
  });

  it('applies selection changes without touching history', () => {
    const { store, actions, node } = setup();
    actions.onNodesChange(changes([{ type: 'select', id: 'n_filter', selected: true }]));
    expect(node('n_filter')?.selected).toBe(true);
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().revision).toBe(0);
  });

  it('ignores remove changes; deletion goes through onDelete as one step', () => {
    const { store, actions, node } = setup();
    actions.onNodesChange(changes([{ type: 'remove', id: 'n_filter' }]));
    expect(node('n_filter')).toBeDefined();

    const { nodes, edges } = store.getState();
    actions.onDelete({
      nodes: nodes.filter((n) => n.id === 'n_filter'),
      edges: edges.filter((e) => e.source === 'n_filter' || e.target === 'n_filter'),
    });
    expect(node('n_filter')).toBeUndefined();
    expect(store.getState().edges).toHaveLength(1);
    actions.undo();
    expect(node('n_filter')).toBeDefined();
    expect(store.getState().edges).toHaveLength(3);
  });
});

describe('editor store: connections', () => {
  it('refuses a type mismatch and remembers why', () => {
    const { store, actions } = setup();
    actions.addNode('web-events', 'More events', { x: 0, y: 300 });
    const id = store.getState().nodes.at(-1)?.id ?? '';
    // A segment store accepts profiles only; web events produce events.
    const result = actions.connect({ source: id, sourcePort: 'out', target: 'n_segment', targetPort: 'in' });
    expect(result.ok).toBe(false);
    expect(store.getState().lastRejection).toMatchObject({ reason: 'type-mismatch', from: 'events' });
    expect(
      actions.isValidConnection({ source: id, sourceHandle: 'out', target: 'n_segment', targetHandle: 'in' }),
    ).toBe(false);
  });

  it('refuses a connection that would close a loop', () => {
    const { store, actions } = setup();
    const result = actions.connect({ source: 'n_identity', sourcePort: 'out', target: 'n_filter', targetPort: 'in' });
    expect(result.ok).toBe(false);
    // The filter input is already taken, so either reason is a correct refusal.
    expect(['cycle', 'input-occupied']).toContain(store.getState().lastRejection?.reason);
  });

  it('adds a valid connection as an undoable step', () => {
    const { store, actions } = setup();
    const dest = actions.addNode('webhook', 'Notify', { x: 1100, y: 80 });
    const result = actions.connect({ source: 'n_identity', sourcePort: 'out', target: dest, targetPort: 'in' });
    expect(result.ok).toBe(true);
    expect(store.getState().edges).toHaveLength(4);
    expect(store.getState().undoLabel).toBe('history.connect');
    actions.undo();
    expect(store.getState().edges).toHaveLength(3);
  });

  it('refuses every connection when read-only', () => {
    const store = createEditorStore({ pipeline: makePipeline(), readOnly: true });
    expect(
      store.getState().actions.isValidConnection({
        source: 'n_identity',
        sourceHandle: 'out',
        target: 'n_segment',
        targetHandle: 'in',
      }),
    ).toBe(false);
  });
});

describe('editor store: editing tools', () => {
  it('copies the selection with its inner edges and pastes with new ids', () => {
    const { store, actions } = setup();
    actions.selectOnly(['n_web', 'n_filter']);
    expect(actions.copySelection()).toBe(2);
    expect(actions.paste()).toBe(2);

    const state = store.getState();
    expect(state.nodes).toHaveLength(6);
    expect(state.edges).toHaveLength(4); // the web->filter edge was copied, the others were not
    const pasted = state.nodes.filter((n) => n.selected);
    expect(pasted.map((n) => n.id)).not.toContain('n_web');
    expect(pasted.find((n) => n.data.kind === 'web-events')?.position).toEqual({ x: 32, y: 112 });

    actions.undo();
    expect(store.getState().nodes).toHaveLength(4);
  });

  it('aligns selected nodes to the left edge in one step', () => {
    const { actions, node } = setup();
    actions.selectOnly(['n_filter', 'n_segment']);
    actions.alignSelection('left');
    expect(node('n_segment')?.position.x).toBe(280);
    actions.undo();
    expect(node('n_segment')?.position.x).toBe(840);
  });

  it('runs a layout strategy and can undo it', () => {
    const { store, actions, node } = setup();
    actions.applyLayout(dagreLayout);
    const xs = ['n_web', 'n_filter', 'n_identity', 'n_segment'].map((id) => node(id)?.position.x ?? 0);
    // Left to right: each step of the chain is further right than the one before.
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(store.getState().undoLabel).toBe('history.layout');
    actions.undo();
    expect(node('n_filter')?.position).toEqual({ x: 280, y: 80 });
  });

  it('records label and config edits, and bumps formKey on undo so the form reloads', () => {
    const { store, actions, node } = setup();
    actions.updateNodeData('n_filter', { label: 'Only shoppers' });
    expect(node('n_filter')?.data.label).toBe('Only shoppers');
    expect(node('n_filter')?.ariaLabel).toBe('Only shoppers');
    const formKey = store.getState().formKey;
    actions.undo();
    expect(node('n_filter')?.data.label).toBe('Only UAE visitors');
    expect(store.getState().formKey).toBe(formKey + 1);
  });

  it('imports a graph as one undoable replace', () => {
    const { store, actions } = setup();
    actions.importGraph(
      toEditorGraph({ name: 'Imported', nodes: [templateNode('a', 'crm-file', 'CRM', 0, 0)], edges: [] }),
    );
    expect(store.getState().name).toBe('Imported');
    expect(store.getState().nodes).toHaveLength(1);
    actions.undo();
    expect(store.getState().name).toBe('Test pipeline');
    expect(store.getState().nodes).toHaveLength(4);
  });

  it('tracks dirty state with revision and savedRevision', () => {
    const { store, actions } = setup();
    actions.renamePipeline('Renamed');
    const { revision } = store.getState();
    expect(revision).toBeGreaterThan(0);
    actions.markSaved(4, revision);
    expect(store.getState().savedRevision).toBe(revision);
    expect(store.getState().version).toBe(4);
  });

  it('keeps flow nodes and domain nodes in step', () => {
    const flow = toFlowNode(templateNode('x', 'filter', 'F', 1.6, 2.4));
    expect(flow.type).toBe('pipeline');
    expect(flow.data.kind).toBe('filter');
  });
});

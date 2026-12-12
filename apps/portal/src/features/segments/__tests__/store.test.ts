/**
 * WHAT   Unit tests for the builder store: edits, undo/redo, typing coalescing, dirty state,
 *        keyboard moves and the "saved while typing" case.
 * WHY    The store holds all the editing logic. Testing it without React is fast and exact.
 * TOPIC  Testing a zustand vanilla store; the Command pattern; fake timers for time windows.
 * HOW    Each test builds a fresh store from a small tree and calls `actions` directly.
 *        Coalescing depends on time, so those tests use `vi.useFakeTimers()` (it also fakes Date).
 * TRADE-OFF  These tests do not cover rendering; the integration tests do that.
 * SAY IT "Logic lives in the store, so most behaviour is tested without a DOM."
 * SEE    apps/portal/src/features/segments/store.ts, packages/domain/src/history/history.ts
 */
import {
  createGroup,
  findField,
  type SegmentCondition,
  type SegmentFieldDef,
  type SegmentGroup,
} from '@atlas/domain/segments';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBuilderStore, selectIsDirty, type SegmentDetails } from '../store.ts';

function field(key: string): SegmentFieldDef {
  const found = findField(key);
  if (!found) throw new Error(`missing field ${key}`);
  return found;
}

const DETAILS: SegmentDetails = { name: 'Test', description: '', status: 'draft', schedule: { kind: 'manual' } };

function setup(root: SegmentGroup = createGroup('and', [])) {
  const store = createBuilderStore({ root, details: DETAILS, version: 1 });
  return { store, actions: store.getState().actions };
}

/** Reads the condition at a top-level index, failing loudly if it is not a condition. */
function conditionAt(root: SegmentGroup, index: number): SegmentCondition {
  const node = root.children[index];
  if (node?.kind !== 'condition') throw new Error(`no condition at ${String(index)}`);
  return node;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('builder store', () => {
  it('starts clean, becomes dirty on an edit and clean again on undo', () => {
    const { store, actions } = setup();
    expect(selectIsDirty(store.getState())).toBe(false);
    actions.addCondition([], field('city'));
    expect(store.getState().root.children).toHaveLength(1);
    expect(selectIsDirty(store.getState())).toBe(true);
    expect(store.getState().lastLabel).toBe('Add rule');
    actions.undo();
    expect(store.getState().root.children).toHaveLength(0);
    // Undo restores the very same object, so the reference check says "clean".
    expect(selectIsDirty(store.getState())).toBe(false);
    expect(store.getState().canRedo).toBe(true);
    actions.redo();
    expect(store.getState().root.children).toHaveLength(1);
  });

  it('builds a nested group that starts with one rule', () => {
    const { store, actions } = setup();
    const id = actions.addGroup([], field('tier'));
    const group = store.getState().root.children[0];
    expect(group?.kind).toBe('group');
    expect(group?.id).toBe(id);
    if (group?.kind !== 'group') return;
    expect(group.op).toBe('or');
    expect(group.children).toHaveLength(1);
  });

  it('coalesces value edits on the same rule into one undo step', () => {
    vi.useFakeTimers();
    const { store, actions } = setup();
    actions.addCondition([], field('lifetimeValue'));
    const start = conditionAt(store.getState().root, 0);
    for (const value of [1, 12, 120]) {
      vi.advanceTimersByTime(100);
      actions.updateCondition([0], { ...start, fieldType: 'number', operator: 'gte', value });
    }
    expect(conditionAt(store.getState().root, 0)).toMatchObject({ value: 120 });
    actions.undo();
    // One undo removes all three keystrokes, back to the rule as added.
    expect(conditionAt(store.getState().root, 0)).toEqual(start);
  });

  it('starts a new undo step after the coalescing window or a blur', () => {
    vi.useFakeTimers();
    const { store, actions } = setup();
    actions.addCondition([], field('lifetimeValue'));
    const start = conditionAt(store.getState().root, 0);
    const withValue = (value: number) =>
      ({ ...start, fieldType: 'number', operator: 'gte', value }) as SegmentCondition;
    actions.updateCondition([0], withValue(1));
    actions.breakCoalescing();
    actions.updateCondition([0], withValue(2));
    vi.advanceTimersByTime(5000);
    actions.updateCondition([0], withValue(3));
    actions.undo();
    expect(conditionAt(store.getState().root, 0)).toMatchObject({ value: 2 });
    actions.undo();
    expect(conditionAt(store.getState().root, 0)).toMatchObject({ value: 1 });
  });

  it('ignores edits that change nothing (no empty undo steps)', () => {
    const { store, actions } = setup();
    actions.setGroupOp([], 'and');
    expect(store.getState().canUndo).toBe(false);
    expect(actions.moveBy([0], -1)).toBeNull();
    expect(store.getState().canUndo).toBe(false);
  });

  it('moves a rule with the keyboard and returns its new path', () => {
    const { store, actions } = setup();
    actions.addCondition([], field('city'));
    actions.addCondition([], field('tier'));
    expect(actions.moveBy([1], -1)).toEqual([0]);
    expect(conditionAt(store.getState().root, 0).field).toBe('tier');
  });

  it('stays dirty when the user typed while a save was in flight', () => {
    const { store, actions } = setup();
    actions.addCondition([], field('city'));
    const sent = store.getState().root;
    const sentDetails = store.getState().details;
    actions.setDetails({ ...sentDetails, name: 'Typed during save' });
    actions.markSaved(sent, sentDetails, 2);
    expect(store.getState().version).toBe(2);
    expect(selectIsDirty(store.getState())).toBe(true);
  });

  it('reset replaces everything and clears history', () => {
    const { store, actions } = setup();
    actions.addCondition([], field('city'));
    const theirs = createGroup('or', []);
    actions.reset(theirs, DETAILS, 7);
    const state = store.getState();
    expect(state.root).toBe(theirs);
    expect(state.version).toBe(7);
    expect(state.canUndo).toBe(false);
    expect(selectIsDirty(state)).toBe(false);
  });
});

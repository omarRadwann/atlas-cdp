/**
 * WHAT   Unit tests for immutable tree edits: structural sharing, insert, remove, duplicate,
 *        drag moves, keyboard moves and the nesting limit.
 * TOPIC  Testing immutable data: check results AND that untouched branches keep their identity.
 */
import { describe, expect, it } from 'vitest';
import { cond, group } from './test-fixtures.ts';
import {
  canAddGroupAt,
  changeOperator,
  conditionFor,
  countConditions,
  duplicateNodeAt,
  findPathById,
  getNodeAt,
  groupDepth,
  insertNodeAt,
  listDropSlots,
  MAX_GROUP_DEPTH,
  moveNode,
  moveNodeBy,
  removeNodeAt,
  updateGroupAt,
  wrapInGroup,
} from './tree.ts';
import type { SegmentGroup, SegmentNode } from './types.ts';

const a = cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] }, 'a');
const b = cond({ fieldType: 'boolean', field: 'consent.ads', operator: 'isTrue', value: null }, 'b');
const c = cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'gte', value: 100 }, 'c');
const d = cond({ fieldType: 'string', field: 'email', operator: 'isSet', value: null }, 'd');

/** root: [a, inner(or)[b, c], d] */
function sample(): SegmentGroup {
  return group('and', [a, group('or', [b, c], 'inner'), d], 'root');
}
const ids = (node: SegmentNode | undefined): string[] =>
  node?.kind === 'group' ? node.children.map((child) => child.id) : [];

describe('reading', () => {
  it('finds nodes by path and by id', () => {
    const root = sample();
    expect(getNodeAt(root, [1, 1])?.id).toBe('c');
    expect(getNodeAt(root, [5])).toBeUndefined();
    expect(findPathById(root, 'c')).toEqual([1, 1]);
    expect(findPathById(root, 'zzz')).toBeUndefined();
    expect(countConditions(root)).toBe(4);
    expect(groupDepth(root)).toBe(2);
  });
});

describe('structural sharing', () => {
  it('copies only the path to the change', () => {
    const root = sample();
    const next = updateGroupAt(root, [1], (g) => ({ ...g, op: 'and' }));
    expect(next).not.toBe(root);
    expect(next.children[1]).not.toBe(root.children[1]);
    // Untouched siblings are the SAME objects, so memoised rows skip rendering.
    expect(next.children[0]).toBe(root.children[0]);
    expect(next.children[2]).toBe(root.children[2]);
  });

  it('returns the same root when nothing changes', () => {
    const root = sample();
    expect(updateGroupAt(root, [9], (g) => ({ ...g, not: true }))).toBe(root);
    expect(updateGroupAt(root, [0], (g) => ({ ...g, not: true }))).toBe(root); // [0] is a condition
    expect(removeNodeAt(root, [])).toBe(root);
  });
});

describe('insert, remove, duplicate, wrap', () => {
  it('inserts at an index and clamps out-of-range indexes', () => {
    const root = sample();
    expect(ids(insertNodeAt(root, [1], 0, a))).toEqual(ids(root));
    expect(ids(getNodeAt(insertNodeAt(root, [1], 0, d), [1]))).toEqual(['d', 'b', 'c']);
    expect(ids(insertNodeAt(root, [], 99, b))).toEqual(['a', 'inner', 'd', 'b']);
  });

  it('removes a node', () => {
    expect(ids(removeNodeAt(sample(), [1]))).toEqual(['a', 'd']);
    expect(ids(getNodeAt(removeNodeAt(sample(), [1, 0]), [1]))).toEqual(['c']);
  });

  it('duplicates with fresh ids, right after the original', () => {
    const next = duplicateNodeAt(sample(), [1]);
    expect(next.children).toHaveLength(4);
    const copy = next.children[2];
    expect(copy?.kind).toBe('group');
    expect(copy?.id).not.toBe('inner');
    expect(ids(copy)).not.toEqual(['b', 'c']);
    expect(ids(copy)).toHaveLength(2);
  });

  it('wraps a node in a new group', () => {
    const next = wrapInGroup(sample(), [0], 'or');
    const wrapper = next.children[0];
    expect(wrapper?.kind === 'group' && wrapper.op).toBe('or');
    expect(ids(wrapper)).toEqual(['a']);
  });
});

describe('moveNode (drag and drop)', () => {
  it('moves forward inside the same group (index is measured before removal)', () => {
    const result = moveNode(sample(), [0], [], 3);
    expect(ids(result?.root)).toEqual(['inner', 'd', 'a']);
    expect(result?.path).toEqual([2]);
  });

  it('moves backward inside the same group', () => {
    const result = moveNode(sample(), [2], [], 0);
    expect(ids(result?.root)).toEqual(['d', 'a', 'inner']);
    expect(result?.path).toEqual([0]);
  });

  it('moves into another group', () => {
    const result = moveNode(sample(), [0], [1], 1);
    expect(ids(result?.root)).toEqual(['inner', 'd']);
    expect(ids(getNodeAt(result?.root ?? sample(), [0]))).toEqual(['b', 'a', 'c']);
    expect(result?.path).toEqual([0, 1]);
  });

  it('moves out of a group', () => {
    const result = moveNode(sample(), [1, 1], [], 0);
    expect(ids(result?.root)).toEqual(['c', 'a', 'inner', 'd']);
  });

  it('refuses to drop a group inside itself or to move the root', () => {
    expect(moveNode(sample(), [1], [1], 0)).toBeNull();
    expect(moveNode(sample(), [], [], 0)).toBeNull();
    expect(moveNode(sample(), [0], [0], 0)).toBeNull(); // target is a condition
  });

  it('refuses moves past the nesting limit', () => {
    // A chain of MAX_GROUP_DEPTH groups: the deepest one cannot take another group.
    let deepest: SegmentGroup = group('and', [a], 'g4');
    for (let level = MAX_GROUP_DEPTH - 1; level >= 1; level--) deepest = group('and', [deepest], `g${String(level)}`);
    const root = group('and', [deepest.children[0] ?? a, group('or', [b], 'extra')], 'root');
    // root(1) > g2(2) > g3(3) > g4(4); moving 'extra'(a group) under g4 would make depth 5.
    expect(moveNode(root, [1], [0, 0, 0], 0)).toBeNull();
    expect(canAddGroupAt([0, 0, 0])).toBe(false);
    expect(canAddGroupAt([0])).toBe(true);
  });
});

describe('moveNodeBy (keyboard)', () => {
  it('lists drop slots in reading order', () => {
    expect(listDropSlots(group('and', [a, group('or', [b], 'x')], 'r'))).toEqual([
      { parentPath: [], index: 0 },
      { parentPath: [], index: 1 },
      { parentPath: [1], index: 0 },
      { parentPath: [1], index: 1 },
      { parentPath: [], index: 2 },
    ]);
  });

  it('steps into the next group, through it, and out again', () => {
    let root = sample();
    let path: readonly number[] = [0];
    const visited: string[] = [];
    for (;;) {
      const step = moveNodeBy(root, path, 1);
      if (!step) break;
      root = step.root;
      path = step.path;
      visited.push(path.join('.'));
    }
    // From the top: into the group (3 slots), out after it, then past `d` to the end.
    // (While `a` is inside the group, the group is the first child, so paths start with 0.)
    expect(visited).toEqual(['0.0', '0.1', '0.2', '1', '2']);
    expect(ids(root)).toEqual(['inner', 'd', 'a']);
    expect(moveNodeBy(root, path, 1)).toBeNull();
  });

  it('moves up and stops at the top', () => {
    const up = moveNodeBy(sample(), [1, 0], -1);
    expect(up?.path).toEqual([1]);
    expect(ids(up?.root)).toEqual(['a', 'b', 'inner', 'd']);
    expect(moveNodeBy(sample(), [0], -1)).toBeNull();
  });
});

describe('changeOperator', () => {
  it('keeps the value when it still fits and reshapes it when it does not', () => {
    const number = cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'gt', value: 5 });
    expect(changeOperator(number, 'between')).toMatchObject({ operator: 'between', value: [5, 5] });
    expect(changeOperator(changeOperator(number, 'between'), 'lte')).toMatchObject({ operator: 'lte', value: 5 });
    const text = cond({ fieldType: 'string', field: 'email', operator: 'contains', value: 'x' });
    expect(changeOperator(text, 'isSet')).toMatchObject({ operator: 'isSet', value: null });
    expect(changeOperator(text, 'nonsense')).toBe(text);
    const date = conditionFor('createdAt');
    expect(changeOperator(date, 'between')).toMatchObject({ operator: 'between', value: ['', ''] });
  });
});

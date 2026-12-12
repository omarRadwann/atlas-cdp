/**
 * WHAT   Immutable edits on the segment tree, addressed by path: read, update, insert, remove,
 *        duplicate and move (by drag target or one step up/down for the keyboard).
 * WHY    The builder, undo/redo and React all need edits that never change the old tree.
 *        React compares references to decide what to re-render; undo keeps the old root.
 * TOPIC  Immutable updates with structural sharing; recursion on a Composite tree.
 * HOW    Every edit walks down the path and copies ONLY the groups on that path. All other
 *        subtrees are reused as-is (structural sharing), so an edit costs O(depth), and
 *        memoised rows whose node did not change keep the same reference and skip rendering.
 *        A path is an array of child indexes from the root (`[]` = the root).
 * TRADE-OFF  Paths change when siblings move, so React keys and focus use node ids instead.
 *        Immer would let us write "mutating" code; plain recursion shows what Immer hides.
 * SAY IT "Structural sharing copies only the path to the change, so unchanged branches keep
 *        their identity and memoised components skip work."
 * SEE    packages/domain/src/segments/tree.test.ts, apps/portal/src/features/segments/store.ts,
 *        learn/patterns/composite
 */
import { findField, OPERATORS } from './fields.ts';
import type { SegmentFieldDef } from './fields.ts';
import type { GroupOp, NodeId, NodePath, SegmentCondition, SegmentGroup, SegmentNode } from './types.ts';

/** Deepest allowed group nesting. The root group is depth 1. */
export const MAX_GROUP_DEPTH = 4;

/** Most conditions in one segment. Keeps evaluation and the UI fast. */
export const MAX_CONDITIONS = 40;

let idCounter = 0;

/**
 * A new node id, unique in this page session.
 * WHY not crypto.randomUUID: the domain package targets plain ES2023 (no DOM or Node types),
 * and ids only need to be unique inside one tree.
 * @example makeNodeId() // 'n_k3f9_12'
 */
export function makeNodeId(): NodeId {
  idCounter += 1;
  return `n_${Math.random().toString(36).slice(2, 6)}_${String(idCounter)}`;
}

/**
 * A new empty group.
 * @example createGroup('or')
 */
export function createGroup(op: GroupOp = 'and', children: readonly SegmentNode[] = []): SegmentGroup {
  return { kind: 'group', id: makeNodeId(), op, not: false, children };
}

/**
 * A new condition for a field, with the field type's first operator and a sensible default value.
 * WHY a switch per type: the compiler checks each default value against its operator.
 * @example createCondition(findField('city')!) // city in []
 */
export function createCondition(field: SegmentFieldDef): SegmentCondition {
  const base = { kind: 'condition', id: makeNodeId(), field: field.key } as const;
  switch (field.type) {
    case 'string':
      return { ...base, fieldType: 'string', operator: 'equals', value: '' };
    case 'number':
      return { ...base, fieldType: 'number', operator: 'gte', value: 0 };
    case 'date':
      return { ...base, fieldType: 'date', operator: 'inLastDays', value: 30 };
    case 'enum':
      return { ...base, fieldType: 'enum', operator: 'in', value: [] };
    case 'boolean':
      return { ...base, fieldType: 'boolean', operator: 'isTrue', value: null };
    case 'event':
      return { ...base, fieldType: 'event', operator: 'atLeast', value: 1, withinDays: 30 };
  }
}

/**
 * A condition for a field key from the built-in catalog; throws for unknown keys (programmer error).
 * @example conditionFor('tier')
 */
export function conditionFor(fieldKey: string): SegmentCondition {
  const field = findField(fieldKey);
  if (!field) throw new Error(`Unknown segment field "${fieldKey}"`);
  return createCondition(field);
}

/**
 * The default value when the user picks a different operator for the same field.
 * The old value is kept when it still fits (e.g. 'gt' -> 'gte' keeps the number).
 * @example changeOperator(cond, 'between')
 */
export function changeOperator(condition: SegmentCondition, operator: string): SegmentCondition {
  switch (condition.fieldType) {
    case 'string': {
      if (operator === 'isSet' || operator === 'isNotSet') return { ...condition, operator, value: null };
      if (operator === 'equals' || operator === 'notEquals' || operator === 'contains' || operator === 'startsWith') {
        return { ...condition, operator, value: typeof condition.value === 'string' ? condition.value : '' };
      }
      return condition;
    }
    case 'number': {
      const single = typeof condition.value === 'number' ? condition.value : condition.value[0];
      if (operator === 'between') return { ...condition, operator, value: [single, single] };
      if (
        operator === 'eq' ||
        operator === 'neq' ||
        operator === 'gt' ||
        operator === 'gte' ||
        operator === 'lt' ||
        operator === 'lte'
      ) {
        return { ...condition, operator, value: single };
      }
      return condition;
    }
    case 'date': {
      if (operator === 'inLastDays' || operator === 'notInLastDays') {
        return { ...condition, operator, value: typeof condition.value === 'number' ? condition.value : 30 };
      }
      const current = condition.value;
      const day = typeof current === 'string' ? current : typeof current === 'number' ? '' : current[0];
      if (operator === 'before' || operator === 'after') return { ...condition, operator, value: day };
      if (operator === 'between') return { ...condition, operator, value: [day, day] };
      return condition;
    }
    case 'enum':
      return operator === 'in' || operator === 'notIn' ? { ...condition, operator } : condition;
    case 'boolean':
      return operator === 'isTrue' || operator === 'isFalse' ? { ...condition, operator, value: null } : condition;
    case 'event':
      return operator === 'atLeast' || operator === 'atMost' || operator === 'exactly'
        ? { ...condition, operator }
        : condition;
  }
}

/**
 * The operators allowed for this condition's field type.
 * @example operatorsFor(conditionFor('tier')) // ['in', 'notIn']
 */
export function operatorsFor(condition: SegmentCondition): readonly string[] {
  return OPERATORS[condition.fieldType];
}

/**
 * The node at a path, or undefined.
 * @example getNodeAt(root, [0, 1])
 */
export function getNodeAt(root: SegmentGroup, path: NodePath): SegmentNode | undefined {
  let node: SegmentNode = root;
  for (const index of path) {
    if (node.kind !== 'group') return undefined;
    const child: SegmentNode | undefined = node.children[index];
    if (!child) return undefined;
    node = child;
  }
  return node;
}

/**
 * The group at a path, or undefined when the path is missing or points at a condition.
 * @example getGroupAt(root, []) === root
 */
export function getGroupAt(root: SegmentGroup, path: NodePath): SegmentGroup | undefined {
  const node = getNodeAt(root, path);
  return node?.kind === 'group' ? node : undefined;
}

/**
 * Replaces the node at `path` with `fn(node)`. Copies only the groups on the path.
 * Returns the same root when the path does not exist or nothing changed.
 * @example updateNodeAt(root, [0], (n) => ({ ...n, not: true }))
 */
export function updateNodeAt(root: SegmentGroup, path: NodePath, fn: (node: SegmentNode) => SegmentNode): SegmentGroup {
  const next = updateRec(root, path, 0, fn);
  // WHY the check: the root must stay a group; an edit that replaces it with a condition is a bug.
  return next.kind === 'group' ? next : root;
}

function updateRec(
  node: SegmentNode,
  path: NodePath,
  depth: number,
  fn: (node: SegmentNode) => SegmentNode,
): SegmentNode {
  if (depth === path.length) return fn(node);
  if (node.kind !== 'group') return node;
  const index = path[depth];
  if (index === undefined) return node;
  const child = node.children[index];
  if (!child) return node;
  const nextChild = updateRec(child, path, depth + 1, fn);
  // PITFALL: always copying would give every ancestor a new reference even for a no-op edit.
  if (nextChild === child) return node;
  const children = node.children.slice();
  children[index] = nextChild;
  return { ...node, children };
}

/**
 * Updates the GROUP at a path (no-op when the path points at a condition).
 * @example updateGroupAt(root, [], (g) => ({ ...g, op: 'or' }))
 */
export function updateGroupAt(
  root: SegmentGroup,
  path: NodePath,
  fn: (group: SegmentGroup) => SegmentGroup,
): SegmentGroup {
  return updateNodeAt(root, path, (node) => (node.kind === 'group' ? fn(node) : node));
}

/**
 * Inserts a node into the group at `parentPath`, at `index` (clamped to the list).
 * @example insertNodeAt(root, [], root.children.length, conditionFor('city'))
 */
export function insertNodeAt(root: SegmentGroup, parentPath: NodePath, index: number, node: SegmentNode): SegmentGroup {
  return updateGroupAt(root, parentPath, (group) => {
    const at = Math.max(0, Math.min(index, group.children.length));
    return { ...group, children: [...group.children.slice(0, at), node, ...group.children.slice(at)] };
  });
}

/**
 * Removes the node at `path`. The root itself cannot be removed.
 * @example removeNodeAt(root, [2])
 */
export function removeNodeAt(root: SegmentGroup, path: NodePath): SegmentGroup {
  if (path.length === 0) return root;
  const parentPath = path.slice(0, -1);
  const index = path[path.length - 1] ?? -1;
  return updateGroupAt(root, parentPath, (group) =>
    index >= 0 && index < group.children.length
      ? { ...group, children: group.children.filter((_, i) => i !== index) }
      : group,
  );
}

/**
 * A deep copy of a node with fresh ids (needed so the copy has its own React keys).
 * @example cloneWithNewIds(root.children[0]!)
 */
export function cloneWithNewIds<N extends SegmentNode>(node: N): N {
  if (node.kind === 'group') {
    // Spreading a generic `N` gives `N & { ... }`, so the copy keeps the caller's exact type.
    return { ...node, id: makeNodeId(), children: node.children.map((child) => cloneWithNewIds(child)) };
  }
  return { ...node, id: makeNodeId() };
}

/**
 * Copies the node at `path` and inserts the copy right after it.
 * @example duplicateNodeAt(root, [0])
 */
export function duplicateNodeAt(root: SegmentGroup, path: NodePath): SegmentGroup {
  const node = getNodeAt(root, path);
  if (!node || path.length === 0) return root;
  const index = path[path.length - 1] ?? 0;
  return insertNodeAt(root, path.slice(0, -1), index + 1, cloneWithNewIds(node));
}

/**
 * The path of the node with this id, or undefined.
 * @example findPathById(root, 'n_ab_3') // [1, 0]
 */
export function findPathById(root: SegmentGroup, id: NodeId): NodePath | undefined {
  if (root.id === id) return [];
  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i];
    if (!child) continue;
    if (child.id === id) return [i];
    if (child.kind === 'group') {
      const inner = findPathById(child, id);
      if (inner) return [i, ...inner];
    }
  }
  return undefined;
}

/**
 * How many groups deep a node is: the root is 1, its child groups are 2, ...
 * @example groupDepth(root) // 1 for a flat tree
 */
export function groupDepth(node: SegmentNode): number {
  if (node.kind !== 'group') return 0;
  let deepest = 0;
  for (const child of node.children) deepest = Math.max(deepest, groupDepth(child));
  return 1 + deepest;
}

/**
 * Number of conditions in the tree.
 * @example countConditions(root)
 */
export function countConditions(node: SegmentNode): number {
  if (node.kind === 'condition') return 1;
  return node.children.reduce((sum, child) => sum + countConditions(child), 0);
}

/**
 * True when `prefix` is the start of `path` (or equal to it).
 * @example isPathPrefix([1], [1, 2]) // true
 */
export function isPathPrefix(prefix: NodePath, path: NodePath): boolean {
  return prefix.length <= path.length && prefix.every((value, i) => path[i] === value);
}

/** The result of a successful move: the new root and where the node is now. */
export interface MoveResult {
  readonly root: SegmentGroup;
  readonly path: NodePath;
}

/**
 * Number of groups a node at `parentPath` would sit inside (the root group counts as 1).
 * WHY: a moved group must not push the tree past MAX_GROUP_DEPTH.
 */
function fitsDepth(node: SegmentNode, parentPath: NodePath): boolean {
  return parentPath.length + 1 + groupDepth(node) <= MAX_GROUP_DEPTH;
}

/**
 * Moves a node to `toParentPath` at `toIndex`. Both are given in the CURRENT tree (as a drop
 * target is measured before anything moves). Returns null when the move is not allowed:
 * moving a group into itself, moving the root, or going past the nesting limit.
 * @example
 * moveNode(root, [0], [], 3) // first child to the end of the root
 */
export function moveNode(
  root: SegmentGroup,
  from: NodePath,
  toParentPath: NodePath,
  toIndex: number,
): MoveResult | null {
  if (from.length === 0) return null;
  const node = getNodeAt(root, from);
  if (!node) return null;
  // PITFALL: dropping a group inside its own subtree would detach it from the tree.
  if (isPathPrefix(from, toParentPath)) return null;
  if (!getGroupAt(root, toParentPath)) return null;
  if (!fitsDepth(node, toParentPath)) return null;

  // Convert the target to coordinates in the tree AFTER removal.
  const fromParent = from.slice(0, -1);
  const fromIndex = from[from.length - 1] ?? 0;
  const parent = adjustPathAfterRemoval(toParentPath, from);
  let index = toIndex;
  if (pathsEqual(fromParent, toParentPath) && toIndex > fromIndex) index -= 1;

  const removed = removeNodeAt(root, from);
  const nextRoot = insertNodeAt(removed, parent, index, node);
  const group = getGroupAt(nextRoot, parent);
  const finalIndex = group ? Math.max(0, Math.min(index, group.children.length - 1)) : index;
  return { root: nextRoot, path: [...parent, finalIndex] };
}

/** A path after the node at `removed` is taken out: later siblings on the way shift up by one. */
function adjustPathAfterRemoval(path: NodePath, removed: NodePath): NodePath {
  const parent = removed.slice(0, -1);
  const index = removed[removed.length - 1] ?? 0;
  if (path.length <= parent.length || !isPathPrefix(parent, path)) return path;
  const step = path[parent.length] ?? 0;
  if (step <= index) return path;
  const copy = path.slice();
  copy[parent.length] = step - 1;
  return copy;
}

function pathsEqual(a: NodePath, b: NodePath): boolean {
  return a.length === b.length && a.every((value, i) => b[i] === value);
}

/** One place a node can be dropped: in the group at `parentPath`, before child `index`. */
export interface DropSlot {
  readonly parentPath: NodePath;
  readonly index: number;
}

/**
 * Every drop slot of a tree, in reading order (pre-order).
 * Used by the keyboard: "move down" goes to the next slot, which may be inside another group.
 * @example listDropSlots(root) // [{ parentPath: [], index: 0 }, ...]
 */
export function listDropSlots(root: SegmentGroup): DropSlot[] {
  const slots: DropSlot[] = [];
  const walk = (group: SegmentGroup, path: NodePath) => {
    group.children.forEach((child, i) => {
      slots.push({ parentPath: path, index: i });
      if (child.kind === 'group') walk(child, [...path, i]);
    });
    slots.push({ parentPath: path, index: group.children.length });
  };
  walk(root, []);
  return slots;
}

/**
 * Moves a node one slot up (-1) or down (+1) in reading order, entering and leaving groups.
 * This is the keyboard alternative to drag and drop. Returns null at the ends or when the
 * next slot breaks the nesting limit (then the caller can try the slot after it).
 * @example moveNodeBy(root, [1], -1) // moves the second child above the first
 */
export function moveNodeBy(root: SegmentGroup, path: NodePath, delta: -1 | 1): MoveResult | null {
  if (path.length === 0) return null;
  const node = getNodeAt(root, path);
  if (!node) return null;
  // Work in the tree WITHOUT the node: then the node's current place is exactly one slot.
  const without = removeNodeAt(root, path);
  const slots = listDropSlots(without);
  const parentPath = path.slice(0, -1);
  const index = path[path.length - 1] ?? 0;
  const current = slots.findIndex((slot) => pathsEqual(slot.parentPath, parentPath) && slot.index === index);
  if (current === -1) return null;
  // Skip slots that would break the nesting limit, so one key press always moves somewhere valid.
  for (let i = current + delta; i >= 0 && i < slots.length; i += delta) {
    const slot = slots[i];
    if (!slot) break;
    if (!fitsDepth(node, slot.parentPath)) continue;
    const nextRoot = insertNodeAt(without, slot.parentPath, slot.index, node);
    return { root: nextRoot, path: [...slot.parentPath, slot.index] };
  }
  return null;
}

/**
 * Wraps the node at `path` in a new group (handy for "turn this rule into a group").
 * Returns the root unchanged when the new depth would be too deep.
 * @example wrapInGroup(root, [0], 'or')
 */
export function wrapInGroup(root: SegmentGroup, path: NodePath, op: GroupOp = 'and'): SegmentGroup {
  const node = getNodeAt(root, path);
  if (!node || path.length === 0) return root;
  const group = createGroup(op, [node]);
  if (!fitsDepth(group, path.slice(0, -1))) return root;
  return updateNodeAt(root, path, () => group);
}

/**
 * Can a new group be added inside the group at `parentPath`?
 * @example canAddGroupAt([0, 0, 0]) // false when MAX_GROUP_DEPTH is 4
 */
export function canAddGroupAt(parentPath: NodePath): boolean {
  return parentPath.length + 2 <= MAX_GROUP_DEPTH;
}

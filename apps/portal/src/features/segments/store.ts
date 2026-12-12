/**
 * WHAT   The segment builder store: the rule tree, the saved copy, details, and undo/redo.
 * WHY    The tree changes on every click and keystroke, and many rows read small parts of it.
 *        A Zustand store lets each row subscribe to ITS node only, so typing in one rule does
 *        not re-render the other rules.
 * TOPIC  Zustand vanilla stores + selectors; one store per editor instance; Command pattern.
 * HOW    `createBuilderStore` makes a NEW store (the editor and the wizard each get their own,
 *        passed down by context). Every tree change goes through `edit(label, fn, key)`:
 *        it runs a pure function from `@atlas/domain/segments`, wraps the before/after roots
 *        in a Command and pushes it on the shared history engine. Typing in one input uses a
 *        `coalesceKey`, so a whole word undoes as one step.
 *        "Dirty" is derived: `root !== savedRoot`. Structural sharing means undoing back to the
 *        saved tree returns the very same object, so the page is clean again.
 *        Actions live in a nested `actions` object that never changes, so components can
 *        select them without re-rendering.
 * TRADE-OFF  Commands store whole before/after roots (snapshots) instead of inverse operations.
 *        That is cheap here because unchanged branches are shared. A module-level singleton
 *        store would be simpler but would leak state between the wizard and the editor.
 * SAY IT "One store per editor, selectors per row, and every change is an undoable command."
 * SEE    packages/domain/src/history/history.ts, packages/domain/src/segments/tree.ts,
 *        apps/portal/src/features/segments/hooks/useBuilder.ts, learn/state/zustand
 */
import { createHistory, type Command } from '@atlas/domain';
import {
  changeOperator,
  createCondition,
  createGroup,
  duplicateNodeAt,
  getNodeAt,
  insertNodeAt,
  moveNode,
  moveNodeBy,
  removeNodeAt,
  updateGroupAt,
  updateNodeAt,
  type GroupOp,
  type NodePath,
  type SegmentCondition,
  type SegmentFieldDef,
  type SegmentGroup,
  type SegmentSchedule,
  type SegmentStatus,
} from '@atlas/domain/segments';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** Everything except the rules: edited in the details bar, not undoable. */
export interface SegmentDetails {
  readonly name: string;
  readonly description: string;
  readonly status: SegmentStatus;
  readonly schedule: SegmentSchedule;
}

export interface BuilderActions {
  /** Low-level: apply a pure tree edit as one undoable step. */
  edit(label: string, fn: (root: SegmentGroup) => SegmentGroup, coalesceKey?: string): void;
  addCondition(parentPath: NodePath, field: SegmentFieldDef): string;
  /** Adds an OR group; with `firstField` it starts with one rule, so it is never empty. */
  addGroup(parentPath: NodePath, firstField?: SegmentFieldDef): string;
  remove(path: NodePath): void;
  duplicate(path: NodePath): void;
  setGroupOp(path: NodePath, op: GroupOp): void;
  toggleNot(path: NodePath): void;
  /** Replace a condition (value edits). Edits with the same node id coalesce. */
  updateCondition(path: NodePath, next: SegmentCondition): void;
  changeField(path: NodePath, field: SegmentFieldDef): void;
  changeOperator(path: NodePath, operator: string): void;
  /** Drag and drop: move to a slot measured in the current tree. Returns false when refused. */
  move(from: NodePath, toParent: NodePath, toIndex: number): boolean;
  /** Keyboard move one slot up or down. Returns the new path, or null at the ends. */
  moveBy(path: NodePath, delta: -1 | 1): NodePath | null;
  undo(): void;
  redo(): void;
  /** Ends typing coalescing (e.g. when an input loses focus). */
  breakCoalescing(): void;
  setDetails(details: SegmentDetails): void;
  /** Replace everything (e.g. "take theirs" after a conflict). Clears history. */
  reset(root: SegmentGroup, details: SegmentDetails, version: number): void;
  /** Record what the server now has; the store is clean if nothing changed since `sent`. */
  markSaved(sentRoot: SegmentGroup, sentDetails: SegmentDetails, version: number): void;
}

export interface BuilderState {
  readonly root: SegmentGroup;
  readonly savedRoot: SegmentGroup;
  readonly details: SegmentDetails;
  readonly savedDetails: SegmentDetails;
  /** Server version the current edits are based on (0 for a new segment). */
  readonly version: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Label of the last undoable change, for the "Undo <label>" tooltip. */
  readonly lastLabel: string | null;
  readonly actions: BuilderActions;
}

export type BuilderStore = StoreApi<BuilderState>;

export interface BuilderInit {
  readonly root: SegmentGroup;
  readonly details: SegmentDetails;
  readonly version: number;
}

/**
 * True when there are unsaved changes (derived, never stored).
 * @example const dirty = useBuilder(selectIsDirty);
 */
export const selectIsDirty = (state: BuilderState): boolean =>
  state.root !== state.savedRoot || state.details !== state.savedDetails;

/**
 * Creates a builder store for one editor instance.
 * @example
 * const store = createBuilderStore({ root: createGroup(), details, version: 0 });
 * store.getState().actions.addCondition([], cityField);
 */
export function createBuilderStore(init: BuilderInit): BuilderStore {
  const history = createHistory<SegmentGroup>({ maxDepth: 100, coalesceWindowMs: 1000 });

  return createStore<BuilderState>()((set, get) => {
    const syncHistory = () => {
      const labels = history.undoLabels();
      return { canUndo: history.canUndo(), canRedo: history.canRedo(), lastLabel: labels.at(-1) ?? null };
    };

    const edit: BuilderActions['edit'] = (label, fn, coalesceKey) => {
      const before = get().root;
      const after = fn(before);
      // A no-op edit (e.g. a refused move) must not create an empty undo step.
      if (after === before) return;
      const command: Command<SegmentGroup> = {
        label,
        // Snapshot command: thanks to structural sharing, before/after share most nodes.
        apply: () => after,
        revert: () => before,
        ...(coalesceKey === undefined ? {} : { coalesceKey }),
      };
      set({ root: history.execute(before, command), ...syncHistory() });
    };

    const actions: BuilderActions = {
      edit,
      addCondition(parentPath, field) {
        const condition = createCondition(field);
        edit('Add rule', (root) => {
          const parent = getNodeAt(root, parentPath);
          const at = parent?.kind === 'group' ? parent.children.length : 0;
          return insertNodeAt(root, parentPath, at, condition);
        });
        return condition.id;
      },
      addGroup(parentPath, firstField) {
        const group = createGroup('or', firstField ? [createCondition(firstField)] : []);
        edit('Add group', (root) => {
          const parent = getNodeAt(root, parentPath);
          const at = parent?.kind === 'group' ? parent.children.length : 0;
          return insertNodeAt(root, parentPath, at, group);
        });
        return group.id;
      },
      remove(path) {
        edit('Remove', (root) => removeNodeAt(root, path));
      },
      duplicate(path) {
        edit('Duplicate', (root) => duplicateNodeAt(root, path));
      },
      setGroupOp(path, op) {
        edit(op === 'and' ? 'Match all' : 'Match any', (root) =>
          updateGroupAt(root, path, (g) => (g.op === op ? g : { ...g, op })),
        );
      },
      toggleNot(path) {
        edit('Toggle NOT', (root) => updateGroupAt(root, path, (g) => ({ ...g, not: !g.not })));
      },
      updateCondition(path, next) {
        edit('Edit value', (root) => updateNodeAt(root, path, () => next), `value:${next.id}`);
      },
      changeField(path, field) {
        edit('Change field', (root) =>
          updateNodeAt(root, path, (node) => ({ ...createCondition(field), id: node.id })),
        );
      },
      changeOperator(path, operator) {
        edit('Change operator', (root) =>
          updateNodeAt(root, path, (node) => (node.kind === 'condition' ? changeOperator(node, operator) : node)),
        );
      },
      move(from, toParent, toIndex) {
        const result = moveNode(get().root, from, toParent, toIndex);
        if (!result) return false;
        edit('Move', () => result.root);
        return true;
      },
      moveBy(path, delta) {
        const result = moveNodeBy(get().root, path, delta);
        if (!result) return null;
        edit('Move', () => result.root);
        return result.path;
      },
      undo() {
        set({ root: history.undo(get().root), ...syncHistory() });
      },
      redo() {
        set({ root: history.redo(get().root), ...syncHistory() });
      },
      breakCoalescing() {
        history.breakCoalescing();
      },
      setDetails(details) {
        set({ details });
      },
      reset(root, details, version) {
        history.clear();
        set({ root, savedRoot: root, details, savedDetails: details, version, ...syncHistory() });
      },
      markSaved(sentRoot, sentDetails, version) {
        // WHY not "savedRoot = root": the user may have kept typing while the save was in flight.
        set({ savedRoot: sentRoot, savedDetails: sentDetails, version });
      },
    };

    return {
      root: init.root,
      savedRoot: init.root,
      details: init.details,
      savedDetails: init.details,
      version: init.version,
      canUndo: false,
      canRedo: false,
      lastLabel: null,
      actions,
    };
  });
}

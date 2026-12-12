/**
 * WHAT   The explorer's Zustand store: the working copy of the neighbourhood graph and its
 *        undo/redo history.
 * WHY    The graph changes often and in many ways (expand, merge, split, undo, redo). Several
 *        components read small parts of it (toolbar: can undo?, panel: selected node,
 *        renderer: the graph). Selectors let each one re-render only when ITS part changes.
 * TOPIC  Zustand: a store with actions, selectors; keeping a non-serialisable helper (the
 *        history engine) in the store's closure; server state vs client state.
 * HOW    - `load` copies a server response in and clears the history (new working copy).
 *          It ignores the same response twice, so React Strict Mode's double effects are safe.
 *        - `addGraph` merges expanded neighbours in (not undoable: it changes the view, not data).
 *        - `commit`, `undo`, `redo` go through `createHistory` from `@atlas/domain`.
 *          `undo`/`redo` RETURN the effect to send to the server; `rollback` reverses a
 *          local undo/redo when that call fails.
 *        - `canUndo`, `canRedo` and the labels are copied into state after each step, because
 *          the history object itself is not reactive.
 *        Selection, layout and renderer live in the URL instead (shareable, back button).
 * TRADE-OFF  A module-level store is a singleton: simple to use, but tests must reset it.
 *        A store per page instance (created in a provider) would isolate better.
 * SAY IT "Zustand holds the editable graph and history; selectors keep re-renders small."
 * SEE    apps/portal/src/features/identity-graph/commands.ts, learn/state/zustand
 */
import { createHistory, type Command } from '@atlas/domain';
import { unionGraphs, type IdentityGraph, type NeighbourhoodResponse } from '@atlas/domain/identity-graph';
import { create } from 'zustand';
import type { IdentityEffect } from './api.ts';
import type { ExplorerDoc } from './commands.ts';

const EMPTY_DOC: ExplorerDoc = { graph: { nodes: [], edges: [] }, effect: null };

export interface ExplorerState {
  /** The response the working copy was loaded from (identity check for `load`). */
  readonly source: NeighbourhoodResponse | null;
  readonly rootId: string | null;
  readonly truncated: boolean;
  readonly doc: ExplorerDoc;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Label of the step `undo` would revert (for the button tooltip). */
  readonly undoLabel: string | null;
  readonly redoLabel: string | null;

  // PITFALL: arrow-property syntax, not method syntax. Selectors pull these out of the object
  // (`useExplorerStore((s) => s.load)`), and lint flags detached methods as `this` bugs.
  readonly load: (response: NeighbourhoodResponse) => void;
  readonly addGraph: (graph: IdentityGraph) => void;
  readonly commit: (command: Command<ExplorerDoc>) => void;
  /** Reverts locally and returns the server call to make, or null if there is nothing to undo. */
  readonly undo: () => IdentityEffect | null;
  readonly redo: () => IdentityEffect | null;
  /** The server refused an undo or redo: put the local graph back. */
  readonly rollback: (kind: 'undo' | 'redo') => void;
  readonly reset: () => void;
}

/**
 * The explorer store hook.
 * @example const graph = useExplorerStore((s) => s.doc.graph);
 */
export const useExplorerStore = create<ExplorerState>()((set, get) => {
  // Lives in the closure: the engine is not data, and must not be copied or serialised.
  const history = createHistory<ExplorerDoc>({ maxDepth: 50 });
  const redoStack: string[] = [];

  const historyState = () => ({
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    undoLabel: history.undoLabels().at(-1) ?? null,
    redoLabel: redoStack.at(-1) ?? null,
  });

  return {
    source: null,
    rootId: null,
    truncated: false,
    doc: EMPTY_DOC,
    canUndo: false,
    canRedo: false,
    undoLabel: null,
    redoLabel: null,

    load(response) {
      if (get().source === response) return;
      history.clear();
      redoStack.length = 0;
      set({
        source: response,
        rootId: response.rootId,
        truncated: response.truncated,
        doc: { graph: response.graph, effect: null },
        ...historyState(),
      });
    },

    addGraph(graph) {
      const doc = get().doc;
      set({ doc: { ...doc, graph: unionGraphs(doc.graph, graph) } });
    },

    commit(command) {
      // The server already made this change; the effect is recorded for redo, not sent now.
      const doc = history.execute(get().doc, command);
      redoStack.length = 0;
      set({ doc, ...historyState() });
    },

    undo() {
      if (!history.canUndo()) return null;
      const label = history.undoLabels().at(-1);
      const doc = history.undo(get().doc);
      if (label !== undefined) redoStack.push(label);
      set({ doc, ...historyState() });
      return doc.effect;
    },

    redo() {
      if (!history.canRedo()) return null;
      const doc = history.redo(get().doc);
      redoStack.pop();
      set({ doc, ...historyState() });
      return doc.effect;
    },

    rollback(kind) {
      // Undo of an undo is a redo (and the other way round); the effect it returns is ignored.
      if (kind === 'undo') {
        const doc = history.redo(get().doc);
        redoStack.pop();
        set({ doc, ...historyState() });
      } else {
        const label = history.undoLabels().at(-1);
        const doc = history.undo(get().doc);
        if (label !== undefined) redoStack.push(label);
        set({ doc, ...historyState() });
      }
    },

    reset() {
      history.clear();
      redoStack.length = 0;
      set({ source: null, rootId: null, truncated: false, doc: EMPTY_DOC, ...historyState() });
    },
  };
});

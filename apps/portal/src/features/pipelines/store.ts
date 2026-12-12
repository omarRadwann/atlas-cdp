/**
 * WHAT   The pipeline editor's Zustand store: the canvas graph (React Flow nodes and edges),
 *        undo/redo, selection helpers, clipboard, save bookkeeping and live run state.
 * WHY    A canvas changes many times per second while the user drags. The state must live
 *        outside React components, and each component must subscribe only to the slice it
 *        reads, so dragging one node does not re-render the side panel.
 * TOPIC  React Flow: CONTROLLED flow (`nodes` + `onNodesChange` -> `changes.applyTo(nodes)`);
 *        undo/redo; Zustand vanilla store + context; fine-grained selectors.
 * HOW    Controlled flow: React Flow never changes nodes itself. It sends a `NodeChangeset`
 *        (select, dimensions, position, remove) to `onNodesChange`. We decide what to do:
 *          - selection, sizes and in-drag positions: apply at once, NOT in history;
 *          - the final position of a drag or an arrow-key move: apply, then record ONE
 *            "move" command (from = position at drag start, to = final position);
 *          - removals: ignored here; `onDelete` receives nodes AND edges together, so one
 *            delete becomes one undo step.
 *        All other edits go through `run(command)`: history.execute + bump `revision`.
 *        `revision !== savedRevision` means "unsaved changes"; autosave watches it.
 *        One store per open pipeline: `createEditorStore` + a React context (not a global
 *        singleton), so two editors or two tests never share state.
 * TRADE-OFF  The store holds React Flow node objects (with `selected`, `measured`) rather than
 *        pure domain nodes. That avoids converting on every frame, at the cost of converting
 *        on save. The alternative, React Flow's uncontrolled mode (`defaultNodes`), is simpler
 *        but makes undo/redo, autosave and validation much harder because the state is hidden.
 * SAY IT "In a controlled React Flow, every change comes to me as data; I choose which changes become undo steps."
 * SEE    apps/portal/src/features/pipelines/model/commands.ts, apps/portal/src/features/pipelines/components/PipelineCanvas.tsx,
 *        learn/react-flow/controlled-flow
 */
import { createHistory, err, ok, type Result } from '@atlas/domain';
import {
  checkConnection,
  defaultConfig,
  reduceRunEvent,
  type ConnectionAttempt,
  type ConnectionRejection,
  type LayoutStrategy,
  type NodeKind,
  type Pipeline,
  type RunEvent,
  type RunState,
  type XYPosition,
} from '@atlas/domain/pipelines';
import { NodeChangeset, EdgeChangeset, type Connection, type EdgeChange, type NodeChange } from '@xyflow/react';
import { nanoid } from 'nanoid';
import { createContext, use } from 'react';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  addElementsCommand,
  moveNodesCommand,
  removeElementsCommand,
  renamePipelineCommand,
  replaceGraphCommand,
  updateNodeDataCommand,
  type EditorCommand,
} from './model/commands.ts';
import { toAttempt } from './model/connection.ts';
import {
  toEditorGraph,
  toGraphLike,
  type EditorGraph,
  type PipelineFlowEdge,
  type PipelineFlowNode,
  type PipelineNodeData,
} from './model/flow-types.ts';

/** Size used for layout before React Flow has measured a node. */
export const DEFAULT_NODE_SIZE = { width: 224, height: 96 } as const;

export type ConflictState = { readonly serverVersion: number | null } | null;

export interface EditorActions {
  /** React Flow `onNodesChange` (controlled flow). */
  onNodesChange: (changes: NodeChangeset<PipelineFlowNode>) => void;
  /** React Flow `onEdgesChange`. */
  onEdgesChange: (changes: EdgeChangeset<PipelineFlowEdge>) => void;
  /** React Flow `onDelete`: one undo step for everything deleted together. */
  onDelete: (params: { nodes: PipelineFlowNode[]; edges: PipelineFlowEdge[] }) => void;
  /** React Flow `isValidConnection`: cheap, synchronous, reads the latest state. */
  isValidConnection: (connection: Connection | PipelineFlowEdge) => boolean;
  /** Adds an edge if the domain rules allow it; returns why not otherwise. */
  connect: (attempt: ConnectionAttempt) => Result<string, ConnectionRejection>;
  /** After a refused drop on the canvas: store the reason so the UI can explain it. */
  explainConnection: (attempt: ConnectionAttempt) => void;
  /** React Flow `onConnect`. Stores the rejection so the UI can explain it. */
  onConnect: (connection: Connection) => void;
  addNode: (kind: NodeKind, label: string, position: XYPosition) => string;
  deleteSelection: () => void;
  deleteNodes: (ids: readonly string[]) => void;
  removeEdges: (ids: readonly string[]) => void;
  updateNodeData: (nodeId: string, patch: Partial<PipelineNodeData>) => void;
  renamePipeline: (name: string) => void;
  selectOnly: (nodeIds: readonly string[]) => void;
  copySelection: () => number;
  paste: () => number;
  alignSelection: (mode: 'left' | 'top' | 'distribute') => void;
  applyLayout: (strategy: LayoutStrategy) => void;
  importGraph: (graph: EditorGraph) => void;
  undo: () => void;
  redo: () => void;
  clearRejection: () => void;
  // Persistence
  markSaved: (version: number, revision: number) => void;
  setConflict: (conflict: ConflictState) => void;
  /** "Keep mine": continue from the server's version number, so the next save overwrites it. */
  rebase: (serverVersion: number) => void;
  /** "Load theirs": replace the draft with the server's pipeline and clear history. */
  loadServerVersion: (pipeline: Pipeline) => void;
  // Runs
  applyRunEvent: (event: RunEvent) => void;
  setRun: (run: RunState | null) => void;
}

export interface EditorState extends EditorGraph {
  readonly pipelineId: string;
  readonly readOnly: boolean;
  /** The server version this draft is based on (sent as `baseVersion`). */
  readonly version: number;
  /** Grows on every undoable change. */
  readonly revision: number;
  /** The revision that was last saved. */
  readonly savedRevision: number;
  readonly conflict: ConflictState;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** i18n key of the next undo step, e.g. 'history.move'. */
  readonly undoLabel: string | null;
  readonly redoLabel: string | null;
  /** Grows when the graph changes from OUTSIDE the config form (undo, import), so the form remounts. */
  readonly formKey: number;
  readonly lastRejection: ConnectionRejection | null;
  readonly clipboard: { readonly nodes: PipelineFlowNode[]; readonly edges: PipelineFlowEdge[] } | null;
  readonly run: RunState | null;
  readonly actions: EditorActions;
}

export interface CreateEditorStoreOptions {
  readonly pipeline: Pipeline;
  readonly readOnly?: boolean;
  /** Injected clock for the history's coalescing window (tests). */
  readonly now?: () => number;
}

export type EditorStore = StoreApi<EditorState>;

const graphOf = (state: EditorGraph): EditorGraph => ({ name: state.name, nodes: state.nodes, edges: state.edges });
const newNodeId = () => `n_${nanoid(8)}`;
const newEdgeId = () => `e_${nanoid(8)}`;
const PASTE_OFFSET = 32;

/**
 * Creates one editor store for one pipeline.
 * @example
 * const store = createEditorStore({ pipeline });
 * store.getState().actions.addNode('filter', 'Filter', { x: 0, y: 0 });
 */
export function createEditorStore(options: CreateEditorStoreOptions): EditorStore {
  // The history lives in this closure, not in React state: it is not rendered, only its flags are.
  const history = createHistory<EditorGraph>(options.now ? { now: options.now } : {});
  /** Start positions of nodes being dragged, to build one "move" command at drag end. */
  const dragStart = new Map<string, XYPosition>();
  let pasteCount = 0;

  return createStore<EditorState>()((set, get) => {
    const historyFlags = () => {
      const labels = history.undoLabels();
      return {
        canUndo: history.canUndo(),
        canRedo: history.canRedo(),
        undoLabel: labels.at(-1) ?? null,
        redoLabel: history.canRedo() ? 'history.redo' : null,
      };
    };

    /** The single door for undoable changes. */
    const run = (command: EditorCommand) => {
      if (get().readOnly) return;
      set((state) => ({
        ...history.execute(graphOf(state), command),
        revision: state.revision + 1,
        ...historyFlags(),
      }));
    };

    const positionsOf = (ids: Iterable<string>): Map<string, XYPosition> => {
      const wanted = new Set(ids);
      return new Map(get().nodes.flatMap((n) => (wanted.has(n.id) ? [[n.id, n.position] as const] : [])));
    };

    const removeNodesAndTheirEdges = (nodeIds: ReadonlySet<string>, extraEdgeIds: ReadonlySet<string> = new Set()) => {
      const { nodes, edges } = get();
      const removedNodes = nodes.filter((n) => nodeIds.has(n.id));
      const removedEdges = edges.filter(
        (e) => extraEdgeIds.has(e.id) || nodeIds.has(e.source) || nodeIds.has(e.target),
      );
      if (removedNodes.length + removedEdges.length > 0) run(removeElementsCommand(removedNodes, removedEdges));
    };

    const actions: EditorActions = {
      onNodesChange(changes) {
        const ephemeral: NodeChange<PipelineFlowNode>[] = [];
        const finished = new Map<string, XYPosition>();
        const current = get().nodes;
        for (const change of changes) {
          // PITFALL: never let React Flow remove nodes here; onDelete does it as one undo step.
          if (change.type === 'remove') continue;
          if (change.type === 'position' && change.position) {
            if (change.dragging === true) {
              if (!dragStart.has(change.id)) {
                const before = current.find((n) => n.id === change.id);
                if (before) dragStart.set(change.id, before.position);
              }
            } else {
              finished.set(change.id, change.position);
            }
          }
          ephemeral.push(change);
        }
        if (ephemeral.length > 0) {
          // React Flow 13: a changeset applies itself (`applyTo`) instead of applyNodeChanges(changes, nodes).
          set((state) => ({ nodes: new NodeChangeset(ephemeral).applyTo(state.nodes) }));
        }
        if (finished.size === 0) return;

        const from = new Map<string, XYPosition>();
        let wasDrag = false;
        for (const id of finished.keys()) {
          const start = dragStart.get(id);
          if (start) wasDrag = true;
          const fallback = current.find((n) => n.id === id)?.position;
          const origin = start ?? fallback;
          if (origin) from.set(id, origin);
          dragStart.delete(id);
        }
        const moved = [...finished].some(([id, to]) => {
          const origin = from.get(id);
          return origin?.x !== to.x || origin.y !== to.y;
        });
        if (!moved) return;
        // Arrow keys send one change per press; a shared key merges a burst of presses into one step.
        const key = wasDrag ? undefined : `move:${[...finished.keys()].sort().join(',')}`;
        run(moveNodesCommand('history.move', from, finished, key));
        if (wasDrag) history.breakCoalescing();
      },

      onEdgesChange(changes) {
        const keep: EdgeChange<PipelineFlowEdge>[] = [];
        for (const change of changes) if (change.type !== 'remove') keep.push(change);
        if (keep.length > 0) set((state) => ({ edges: new EdgeChangeset(keep).applyTo(state.edges) }));
      },

      onDelete({ nodes, edges }) {
        removeNodesAndTheirEdges(new Set(nodes.map((n) => n.id)), new Set(edges.map((e) => e.id)));
      },

      isValidConnection(connection) {
        const { nodes, edges, readOnly } = get();
        if (readOnly) return false;
        return checkConnection(toGraphLike(nodes, edges), toAttempt(connection)).ok;
      },

      connect(attempt) {
        const { nodes, edges } = get();
        const result = checkConnection(toGraphLike(nodes, edges), attempt);
        if (!result.ok) {
          set({ lastRejection: result.error });
          return err(result.error);
        }
        // checkConnection accepts a missing handle id only for single-port nodes, whose ports are 'out' and 'in'.
        const edge: PipelineFlowEdge = {
          id: newEdgeId(),
          type: 'pipeline',
          source: attempt.source,
          sourceHandle: attempt.sourcePort ?? 'out',
          target: attempt.target,
          targetHandle: attempt.targetPort ?? 'in',
        };
        set({ lastRejection: null });
        run(addElementsCommand('history.connect', [], [edge]));
        return ok(edge.id);
      },

      explainConnection(attempt) {
        const { nodes, edges } = get();
        const result = checkConnection(toGraphLike(nodes, edges), attempt);
        set({ lastRejection: result.ok ? null : result.error });
      },

      onConnect(connection) {
        actions.connect(toAttempt(connection));
      },

      addNode(kind, label, position) {
        const id = newNodeId();
        const node: PipelineFlowNode = {
          id,
          type: 'pipeline',
          position,
          ariaLabel: label,
          selected: true,
          data: { kind, label, config: defaultConfig(kind) },
        };
        // Select only the new node, so the config panel opens on it.
        set((state) => ({ nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)) }));
        run(addElementsCommand('history.addNode', [node], []));
        return id;
      },

      deleteSelection() {
        const { nodes, edges } = get();
        removeNodesAndTheirEdges(
          new Set(nodes.filter((n) => n.selected).map((n) => n.id)),
          new Set(edges.filter((e) => e.selected).map((e) => e.id)),
        );
      },

      deleteNodes(ids) {
        removeNodesAndTheirEdges(new Set(ids));
      },

      removeEdges(ids) {
        const wanted = new Set(ids);
        const removed = get().edges.filter((e) => wanted.has(e.id));
        if (removed.length > 0) run(removeElementsCommand([], removed));
      },

      updateNodeData(nodeId, patch) {
        const node = get().nodes.find((n) => n.id === nodeId);
        if (!node) return;
        const before: Partial<PipelineNodeData> = {};
        if (patch.label !== undefined) before.label = node.data.label;
        if (patch.config !== undefined) before.config = node.data.config;
        run(updateNodeDataCommand(nodeId, before, patch));
      },

      renamePipeline(name) {
        const before = get().name;
        if (name !== before) run(renamePipelineCommand(before, name));
      },

      selectOnly(nodeIds) {
        const wanted = new Set(nodeIds);
        set((state) => ({
          nodes: state.nodes.map((n) =>
            Boolean(n.selected) === wanted.has(n.id) ? n : { ...n, selected: wanted.has(n.id) },
          ),
          edges: state.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
        }));
      },

      copySelection() {
        const { nodes, edges } = get();
        const picked = nodes.filter((n) => n.selected);
        const ids = new Set(picked.map((n) => n.id));
        // Only edges with BOTH ends in the selection are copied.
        const inner = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
        set({ clipboard: picked.length > 0 ? { nodes: picked, edges: inner } : null });
        pasteCount = 0;
        return picked.length;
      },

      paste() {
        const clipboard = get().clipboard;
        if (!clipboard || get().readOnly) return 0;
        pasteCount += 1;
        const offset = PASTE_OFFSET * pasteCount;
        const idMap = new Map(clipboard.nodes.map((n) => [n.id, newNodeId()]));
        const nodes: PipelineFlowNode[] = clipboard.nodes.map((n) => ({
          id: idMap.get(n.id) ?? newNodeId(),
          type: 'pipeline',
          position: { x: n.position.x + offset, y: n.position.y + offset },
          ariaLabel: n.data.label,
          selected: true,
          data: { ...n.data },
        }));
        const edges: PipelineFlowEdge[] = clipboard.edges.flatMap((e) => {
          const source = idMap.get(e.source);
          const target = idMap.get(e.target);
          return source && target
            ? [
                {
                  id: newEdgeId(),
                  type: 'pipeline',
                  source,
                  target,
                  sourceHandle: e.sourceHandle ?? null,
                  targetHandle: e.targetHandle ?? null,
                },
              ]
            : [];
        });
        // The pasted copy becomes the selection, ready to be dragged.
        set((state) => ({ nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)) }));
        run(addElementsCommand('history.paste', nodes, edges));
        return nodes.length;
      },

      alignSelection(mode) {
        const selected = get().nodes.filter((n) => n.selected);
        if (selected.length < 2) return;
        const to = new Map<string, XYPosition>();
        if (mode === 'left') {
          const x = Math.min(...selected.map((n) => n.position.x));
          for (const n of selected) to.set(n.id, { x, y: n.position.y });
        } else if (mode === 'top') {
          const y = Math.min(...selected.map((n) => n.position.y));
          for (const n of selected) to.set(n.id, { x: n.position.x, y });
        } else {
          // Equal gaps between nodes from left to right, using their measured widths.
          const sorted = [...selected].sort((a, b) => a.position.x - b.position.x);
          const width = (n: PipelineFlowNode) => n.measured?.width ?? DEFAULT_NODE_SIZE.width;
          const first = sorted[0];
          const last = sorted.at(-1);
          if (!first || !last) return;
          const total = last.position.x + width(last) - first.position.x;
          const gap = (total - sorted.reduce((sum, n) => sum + width(n), 0)) / (sorted.length - 1);
          let x = first.position.x;
          for (const n of sorted) {
            to.set(n.id, { x, y: n.position.y });
            x += width(n) + gap;
          }
        }
        run(moveNodesCommand('history.align', positionsOf(to.keys()), to));
      },

      applyLayout(strategy) {
        const { nodes, edges } = get();
        if (nodes.length === 0) return;
        const placed = strategy.layout(
          nodes.map((n) => ({
            id: n.id,
            width: n.measured?.width ?? DEFAULT_NODE_SIZE.width,
            height: n.measured?.height ?? DEFAULT_NODE_SIZE.height,
          })),
          edges,
          { direction: 'LR', nodeGap: 40, rankGap: 96 },
        );
        run(moveNodesCommand('history.layout', positionsOf(placed.keys()), placed));
      },

      importGraph(graph) {
        run(replaceGraphCommand(graphOf(get()), graph));
        set((state) => ({ formKey: state.formKey + 1 }));
      },

      undo() {
        if (get().readOnly) return;
        set((state) => ({
          ...history.undo(graphOf(state)),
          revision: state.revision + 1,
          formKey: state.formKey + 1,
          ...historyFlags(),
        }));
      },

      redo() {
        if (get().readOnly) return;
        set((state) => ({
          ...history.redo(graphOf(state)),
          revision: state.revision + 1,
          formKey: state.formKey + 1,
          ...historyFlags(),
        }));
      },

      clearRejection() {
        set({ lastRejection: null });
      },

      markSaved(version, revision) {
        set({ version, savedRevision: revision, conflict: null });
      },

      setConflict(conflict) {
        set({ conflict });
      },

      rebase(serverVersion) {
        set({ version: serverVersion, conflict: null });
      },

      loadServerVersion(pipeline) {
        history.clear();
        set((state) => ({
          ...toEditorGraph(pipeline),
          version: pipeline.version,
          revision: 0,
          savedRevision: 0,
          conflict: null,
          formKey: state.formKey + 1,
          ...historyFlags(),
        }));
      },

      applyRunEvent(event) {
        set((state) => ({ run: reduceRunEvent(state.run, event) }));
      },

      setRun(runState) {
        set({ run: runState });
      },
    };

    return {
      ...toEditorGraph(options.pipeline),
      pipelineId: options.pipeline.id,
      readOnly: options.readOnly ?? false,
      version: options.pipeline.version,
      revision: 0,
      savedRevision: 0,
      conflict: null,
      canUndo: false,
      canRedo: false,
      undoLabel: null,
      redoLabel: null,
      formKey: 0,
      lastRejection: null,
      clipboard: null,
      run: null,
      actions,
    };
  });
}

// --- React binding ------------------------------------------------------------------------

/** The store of the editor that is open. Provided by `EditorStoreProvider`. */
export const EditorStoreContext = createContext<EditorStore | null>(null);

/**
 * The raw store, for event handlers that read the latest state without subscribing.
 * @example const store = useEditorStoreApi(); store.getState().actions.undo();
 */
export function useEditorStoreApi(): EditorStore {
  const store = use(EditorStoreContext);
  if (!store) throw new Error('useEditorStore must be used inside <EditorStoreProvider>');
  return store;
}

/**
 * Subscribes to one slice of the editor state. The component re-renders only when that slice
 * changes (compared with Object.is). Return a primitive or a stable reference from the selector.
 * PITFALL: `useEditorStore((s) => ({ a: s.a, b: s.b }))` makes a new object each time and
 * re-renders on EVERY store change; wrap such selectors in `useShallow`.
 * @example const canUndo = useEditorStore((s) => s.canUndo);
 */
export function useEditorStore<T>(selector: (state: EditorState) => T): T {
  return useStore(useEditorStoreApi(), selector);
}

/**
 * The actions object. It never changes, so components that only call actions never re-render.
 * @example const { undo } = useEditorActions();
 */
export function useEditorActions(): EditorActions {
  return useEditorStore((state) => state.actions);
}

/** Selected nodes' ids, joined, as a primitive (cheap to compare). @example useEditorStore(selectSelectedIds) */
export const selectSelectedIds = (state: EditorState): string =>
  state.nodes
    .filter((n) => n.selected)
    .map((n) => n.id)
    .join(',');

/** Is there unsaved work? @example useEditorStore(selectDirty) */
export const selectDirty = (state: EditorState): boolean => state.revision !== state.savedRevision;

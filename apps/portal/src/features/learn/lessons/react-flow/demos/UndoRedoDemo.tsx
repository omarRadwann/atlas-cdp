/**
 * WHAT   Demo: undo and redo on a React Flow canvas with the Command pattern engine from
 *        `@atlas/domain` (`createHistory`). Add, move, connect and delete, then undo/redo with
 *        buttons or Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y.
 * WHY    Every editor needs undo. Doing it with commands keeps each step small and testable.
 * TOPIC  React Flow + Command pattern: which changes become history steps and which do not.
 * HOW    The whole flow `{ nodes, edges }` is one state value. Only USER INTENTS become commands:
 *        add node, connect, delete, and "move" (recorded once on drag STOP, from the start
 *        position to the end position). Selection and the many drag frames are applied directly
 *        and are not history. Delete is caught in `onDelete`; the raw remove changes are dropped
 *        from the changesets so the command is the only thing that removes.
 *        The "Move right" button uses a `coalesceKey`, so fast repeated presses undo as one step.
 * TRADE-OFF  Commands store how to undo (small); snapshots of the whole flow per step would be
 *        simpler but heavier. Keyboard arrow moves inside the canvas are not recorded here.
 * SAY IT "Record intents, not frames: one drag is one command from start to end."
 * SEE    packages/domain/src/history/history.ts, learn/react-flow/undo-redo, learn/patterns/command
 */
import { Badge, Button } from '@atlas/ui';
import { createHistory, type Command } from '@atlas/domain';
import {
  Background,
  EdgeChangeset,
  NodeChangeset,
  ReactFlow,
  addEdge,
  type Connection,
  type Edge,
  type Node,
  type OnDelete,
  type OnEdgesChange,
  type OnNodeDrag,
  type OnNodesChange,
  type XYPosition,
} from '@xyflow/react';
import { useEffect, useRef, useState } from 'react';
import { FlowFrame, Status } from './kit.tsx';

type FlowNode = Node<{ label: string }>;
interface FlowState {
  readonly nodes: FlowNode[];
  readonly edges: Edge[];
}

// --- Commands: each one knows how to apply and how to revert itself. -------------------------
const addNodeCommand = (node: FlowNode): Command<FlowState> => ({
  label: `Add ${node.data.label}`,
  apply: (s) => ({ ...s, nodes: [...s.nodes, node] }),
  revert: (s) => ({ ...s, nodes: s.nodes.filter((n) => n.id !== node.id) }),
});

const connectCommand = (edge: Edge): Command<FlowState> => ({
  label: `Connect ${edge.source} → ${edge.target}`,
  apply: (s) => ({ ...s, edges: addEdge(edge, s.edges) }),
  revert: (s) => ({ ...s, edges: s.edges.filter((e) => e.id !== edge.id) }),
});

const moveCommand = (
  moves: ReadonlyMap<string, { from: XYPosition; to: XYPosition }>,
  coalesceKey?: string,
): Command<FlowState> => {
  const setPositions = (s: FlowState, pick: 'from' | 'to'): FlowState => ({
    ...s,
    nodes: s.nodes.map((n) => {
      const move = moves.get(n.id);
      return move ? { ...n, position: move[pick] } : n;
    }),
  });
  return {
    label: `Move ${[...moves.keys()].join(', ')}`,
    ...(coalesceKey ? { coalesceKey } : {}),
    apply: (s) => setPositions(s, 'to'),
    revert: (s) => setPositions(s, 'from'),
  };
};

/** Captures what is removed NOW, so revert can put back exactly those nodes and edges. */
function removeCommand(
  state: FlowState,
  nodeIds: ReadonlySet<string>,
  edgeIds: ReadonlySet<string>,
): Command<FlowState> {
  const removedNodes = state.nodes.filter((n) => nodeIds.has(n.id));
  // PITFALL: deleting a node must also delete its edges, or undo brings back dangling edges.
  const removedEdges = state.edges.filter((e) => edgeIds.has(e.id) || nodeIds.has(e.source) || nodeIds.has(e.target));
  const removedEdgeIds = new Set(removedEdges.map((e) => e.id));
  return {
    label: `Delete ${String(removedNodes.length)} node(s), ${String(removedEdges.length)} edge(s)`,
    apply: (s) => ({
      nodes: s.nodes.filter((n) => !nodeIds.has(n.id)),
      edges: s.edges.filter((e) => !removedEdgeIds.has(e.id)),
    }),
    revert: (s) => ({ nodes: [...s.nodes, ...removedNodes], edges: [...s.edges, ...removedEdges] }),
  };
}

const initialState: FlowState = {
  nodes: [
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Signup form' } },
    { id: 'b', position: { x: 220, y: 60 }, data: { label: 'Welcome segment' } },
  ],
  edges: [],
};

/** The undo/redo demo. @example <UndoRedoDemo /> */
export default function UndoRedoDemo() {
  // useState with an initializer: one history object for the life of this demo.
  const [history] = useState(() => createHistory<FlowState>({ maxDepth: 50, coalesceWindowMs: 800 }));
  const [state, setState] = useState<FlowState>(initialState);
  const dragStart = useRef(new Map<string, XYPosition>());
  const frame = useRef<HTMLDivElement>(null);

  // PITFALL: never call history.execute/undo inside a setState updater. Strict Mode calls
  // updaters twice in development, so the command would be pushed onto the stack twice.
  const execute = (command: Command<FlowState>) => setState(history.execute(state, command));
  const undo = () => setState(history.undo(state));
  const redo = () => setState(history.redo(state));

  // Keyboard shortcuts only while focus is inside this demo (not the whole page).
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        setState(history.undo(state));
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        setState(history.redo(state));
      }
    }
    node.addEventListener('keydown', onKeyDown);
    return () => node.removeEventListener('keydown', onKeyDown);
    // Re-bound when state changes, so the handler always undoes from the latest state.
  }, [history, state]);

  // Selection and drag frames are applied directly: they are not history steps.
  const onNodesChange: OnNodesChange<FlowNode> = (changes) => {
    const kept = new NodeChangeset<FlowNode>(changes.toArray().filter((c) => c.type !== 'remove'));
    setState((s) => ({ ...s, nodes: kept.applyTo(s.nodes) }));
  };
  const onEdgesChange: OnEdgesChange = (changes) => {
    const kept = new EdgeChangeset<Edge>(changes.toArray().filter((c) => c.type !== 'remove'));
    setState((s) => ({ ...s, edges: kept.applyTo(s.edges) }));
  };
  const onDelete: OnDelete<FlowNode> = ({ nodes, edges }) =>
    execute(removeCommand(state, new Set(nodes.map((n) => n.id)), new Set(edges.map((e) => e.id))));
  const onConnect = (c: Connection) =>
    execute(
      connectCommand({ id: `${c.source}-${c.target}-${Date.now().toString(36)}`, source: c.source, target: c.target }),
    );

  const onNodeDragStart: OnNodeDrag<FlowNode> = (_event, _node, nodes) => {
    dragStart.current = new Map(nodes.map((n) => [n.id, n.position]));
  };
  const onNodeDragStop: OnNodeDrag<FlowNode> = (_event, _node, nodes) => {
    const moves = new Map<string, { from: XYPosition; to: XYPosition }>();
    for (const n of nodes) {
      const from = dragStart.current.get(n.id);
      if (from && (from.x !== n.position.x || from.y !== n.position.y)) moves.set(n.id, { from, to: n.position });
    }
    // One drag = one step. The state already has the end positions, so apply() is a no-op here.
    if (moves.size > 0) execute(moveCommand(moves));
    history.breakCoalescing();
  };

  function addNode() {
    const id = `n${Date.now().toString(36)}`;
    execute(
      addNodeCommand({
        id,
        position: { x: 40 + state.nodes.length * 30, y: 160 },
        data: { label: `Step ${String(state.nodes.length + 1)}` },
      }),
    );
  }

  function moveSelectedRight() {
    const selected = state.nodes.filter((n) => n.selected);
    if (selected.length === 0) return;
    const moves = new Map(
      selected.map((n) => [n.id, { from: n.position, to: { x: n.position.x + 30, y: n.position.y } }]),
    );
    // Same key within 800 ms: the presses merge into one undo step.
    execute(moveCommand(moves, `nudge:${selected.map((n) => n.id).join(',')}`));
  }

  function deleteSelected() {
    const nodeIds = new Set(state.nodes.filter((n) => n.selected).map((n) => n.id));
    const edgeIds = new Set(state.edges.filter((e) => e.selected).map((e) => e.id));
    if (nodeIds.size + edgeIds.size > 0) execute(removeCommand(state, nodeIds, edgeIds));
  }

  function connectLastTwo() {
    const [first, second] = state.nodes.slice(-2);
    if (first && second) onConnect({ source: first.id, target: second.id, sourceHandle: null, targetHandle: null });
  }

  const labels = history.undoLabels();
  const hasSelection = state.nodes.some((n) => n.selected);

  return (
    <div ref={frame} className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={undo} disabled={!history.canUndo()}>
          Undo (Ctrl+Z)
        </Button>
        <Button size="sm" onClick={redo} disabled={!history.canRedo()}>
          Redo (Ctrl+Shift+Z)
        </Button>
        <Button size="sm" variant="outline" onClick={addNode}>
          Add node
        </Button>
        <Button size="sm" variant="outline" onClick={connectLastTwo}>
          Connect the last two nodes
        </Button>
        <Button size="sm" variant="outline" onClick={moveSelectedRight} disabled={!hasSelection}>
          Move selected 30px right
        </Button>
        <Button size="sm" variant="outline" onClick={deleteSelected} disabled={!hasSelection}>
          Delete selected
        </Button>
      </div>
      <FlowFrame label="Undo and redo canvas">
        <ReactFlow<FlowNode>
          nodes={state.nodes}
          edges={state.edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onDelete={onDelete}
          onNodeDragStart={onNodeDragStart}
          onNodeDragStop={onNodeDragStop}
          fitView
        >
          <Background />
        </ReactFlow>
      </FlowFrame>
      <div>
        <p className="text-sm font-medium">Undo stack (newest last)</p>
        <ol className="flex flex-wrap gap-1" dir="ltr">
          {labels.length === 0 ? <li className="text-sm text-muted-foreground">Empty. Do something.</li> : null}
          {labels.map((label, index) => (
            <li key={`${String(index)}-${label}`}>
              <Badge tone={index === labels.length - 1 ? 'primary' : 'outline'}>{label}</Badge>
            </li>
          ))}
        </ol>
      </div>
      <Status>
        Click a node to select it (or Tab to it). Press &ldquo;Move selected&rdquo; three times quickly, then Undo once:
        the three moves merge into one step.
      </Status>
    </div>
  );
}

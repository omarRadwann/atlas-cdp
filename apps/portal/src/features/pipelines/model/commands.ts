/**
 * WHAT   Every undoable change to the canvas, written as a Command (apply + revert).
 * WHY    Undo/redo must cover every change: add, delete, move, connect, edit settings, rename,
 *        paste, align, auto layout and import. Each one is a small object that knows how to do
 *        and undo itself, and the domain `createHistory` keeps the stack.
 * TOPIC  React Flow: undo/redo; Command pattern; Composite (merged commands); immutable updates.
 * HOW    Commands change nodes BY ID and only the fields they own (position, data, the list of
 *        nodes). They never put back a whole old node object for a move, because that would
 *        also bring back an old `selected` flag or an old measured size.
 *        Labels are i18n keys ("history.move"), so the Undo tooltip is translated.
 *        Moves use a `coalesceKey`: ten arrow-key presses on the same nodes become one undo step.
 * TRADE-OFF  Commands are more code than "save a snapshot of everything before each change",
 *        but they use little memory and say exactly what changed (good for a history list).
 * SAY IT "Every edit is a command with apply and revert; undo pops a command and calls revert."
 * SEE    packages/domain/src/history/history.ts, apps/portal/src/features/pipelines/store.ts,
 *        learn/react-flow/undo-redo
 */
import type { Command } from '@atlas/domain';
import type { XYPosition } from '@atlas/domain/pipelines';
import type { EditorGraph, PipelineFlowEdge, PipelineFlowNode, PipelineNodeData } from './flow-types.ts';

export type EditorCommand = Command<EditorGraph>;

/** Resets UI-only flags before a node goes into history, so undo does not restore an old selection. */
function cleanNode(node: PipelineFlowNode): PipelineFlowNode {
  return { ...node, selected: false, dragging: false };
}

function cleanEdge(edge: PipelineFlowEdge): PipelineFlowEdge {
  return { ...edge, selected: false };
}

/**
 * Adds nodes and edges (palette drop, paste, connect).
 * @example history.execute(graph, addElementsCommand('history.addNode', [node], []))
 */
export function addElementsCommand(
  label: string,
  nodes: readonly PipelineFlowNode[],
  edges: readonly PipelineFlowEdge[],
): EditorCommand {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edgeIds = new Set(edges.map((e) => e.id));
  return {
    label,
    apply: (graph) => ({
      ...graph,
      // Filter first, so a redo never adds the same id twice.
      nodes: [...graph.nodes.filter((n) => !nodeIds.has(n.id)), ...nodes],
      edges: [...graph.edges.filter((e) => !edgeIds.has(e.id)), ...edges],
    }),
    revert: (graph) => ({
      ...graph,
      nodes: graph.nodes.filter((n) => !nodeIds.has(n.id)),
      edges: graph.edges.filter((e) => !edgeIds.has(e.id)),
    }),
  };
}

/**
 * Removes nodes and edges. The caller passes the full set (including edges of removed nodes).
 * @example removeElementsCommand(selectedNodes, [...selectedEdges, ...connectedEdges])
 */
export function removeElementsCommand(
  nodes: readonly PipelineFlowNode[],
  edges: readonly PipelineFlowEdge[],
): EditorCommand {
  // Keep a clean copy to put back on undo (without the old selection flag).
  const removedNodes = nodes.map(cleanNode);
  const removedEdges = edges.map(cleanEdge);
  const inverse = addElementsCommand('history.delete', removedNodes, removedEdges);
  return { label: 'history.delete', apply: (s) => inverse.revert(s), revert: (s) => inverse.apply(s) };
}

function setPositions(graph: EditorGraph, positions: ReadonlyMap<string, XYPosition>): EditorGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      const position = positions.get(node.id);
      return position ? { ...node, position } : node;
    }),
  };
}

/**
 * Moves nodes from one set of positions to another (drag, arrow keys, align, auto layout).
 * @example moveNodesCommand('history.move', before, after, 'move:n1')
 */
export function moveNodesCommand(
  label: string,
  from: ReadonlyMap<string, XYPosition>,
  to: ReadonlyMap<string, XYPosition>,
  coalesceKey?: string,
): EditorCommand {
  return {
    label,
    ...(coalesceKey === undefined ? {} : { coalesceKey }),
    apply: (graph) => setPositions(graph, to),
    revert: (graph) => setPositions(graph, from),
  };
}

function patchData(graph: EditorGraph, nodeId: string, patch: Partial<PipelineNodeData>): EditorGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.id === nodeId
        ? {
            ...node,
            // Keep the accessible name in step with the visible label.
            ...(patch.label === undefined ? {} : { ariaLabel: patch.label }),
            data: { ...node.data, ...patch },
          }
        : node,
    ),
  };
}

/**
 * Changes a node's label or settings. Typing in one field merges into one undo step.
 * @example updateNodeDataCommand('n1', { config: old }, { config: next })
 */
export function updateNodeDataCommand(
  nodeId: string,
  before: Partial<PipelineNodeData>,
  after: Partial<PipelineNodeData>,
): EditorCommand {
  const field = after.label === undefined ? 'config' : 'label';
  return {
    label: field === 'label' ? 'history.rename' : 'history.settings',
    coalesceKey: `${field}:${nodeId}`,
    apply: (graph) => patchData(graph, nodeId, after),
    revert: (graph) => patchData(graph, nodeId, before),
  };
}

/**
 * Renames the pipeline itself.
 * @example renamePipelineCommand('Old', 'New')
 */
export function renamePipelineCommand(before: string, after: string): EditorCommand {
  return {
    label: 'history.renamePipeline',
    coalesceKey: 'pipeline-name',
    apply: (graph) => ({ ...graph, name: after }),
    revert: (graph) => ({ ...graph, name: before }),
  };
}

/**
 * Replaces the whole graph (import from a file). Undo brings the old graph back.
 * @example replaceGraphCommand(current, imported)
 */
export function replaceGraphCommand(before: EditorGraph, after: EditorGraph): EditorCommand {
  return { label: 'history.import', apply: () => after, revert: () => before };
}

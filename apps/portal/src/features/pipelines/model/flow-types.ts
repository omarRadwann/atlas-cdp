/**
 * WHAT   The React Flow node and edge types of the pipeline canvas, and converters to and from
 *        the server's `PipelineGraph`.
 * WHY    React Flow needs its own fields (`type`, `selected`, `measured`, `dragging`, handle ids).
 *        The server must not store those. Two shapes, with one place that converts between them.
 * TOPIC  React Flow: typed custom nodes (`Node<Data, Type>`), handles as ports; the Adapter idea
 *        (map an external shape to an internal one at the edge).
 * HOW    A canvas node is `Node<PipelineNodeData, 'pipeline'>`. Its `data` holds what the user
 *        edits (kind, label, settings). An edge's `sourceHandle`/`targetHandle` are the port ids,
 *        so "web-events.out -> filter.in" is an edge between two handles.
 *        PITFALL: React Flow's `Node` data must be a `type` alias (or satisfy
 *        `Record<string, unknown>`); an `interface` does not, and the generic fails to compile.
 * TRADE-OFF  Converting on load and save costs a map over the arrays. Storing React Flow nodes
 *        on the server would skip that, but would leak UI state (selection, sizes) into the API.
 * SAY IT "The canvas works with React Flow nodes; the API works with plain graph nodes; we convert at the edges."
 * SEE    packages/domain/src/pipelines/pipeline.ts, apps/portal/src/features/pipelines/store.ts
 */
import type { GraphLike, NodeKind, PipelineEdge, PipelineGraph, PipelineNode } from '@atlas/domain/pipelines';
import type { Edge, Node } from '@xyflow/react';

/** The MIME type the palette uses to pass a node kind through drag and drop. */
export const NODE_KIND_MIME = 'application/x-atlas-node-kind';

/** What a canvas node carries. A `type` alias, so it fits React Flow's `Record<string, unknown>` bound. */
export type PipelineNodeData = {
  kind: NodeKind;
  label: string;
  config: Record<string, unknown>;
};

/** The one custom node type of the canvas. Every kind renders with the same generic component. */
export type PipelineFlowNode = Node<PipelineNodeData, 'pipeline'>;
/** The one custom edge type (with a delete button and a "data is flowing" animation). */
export type PipelineFlowEdge = Edge<Record<string, never>, 'pipeline'>;

/** What undo/redo changes: the name and the graph. Selection and sizes are not history. */
export interface EditorGraph {
  readonly name: string;
  readonly nodes: PipelineFlowNode[];
  readonly edges: PipelineFlowEdge[];
}

/**
 * Server node -> canvas node.
 * @example toFlowNode(pipeline.nodes[0])
 */
export function toFlowNode(node: PipelineNode): PipelineFlowNode {
  return {
    id: node.id,
    type: 'pipeline',
    position: node.position,
    // The node wrapper uses this as its accessible name, so screen readers say "Only UAE visitors, node".
    ariaLabel: node.label,
    data: { kind: node.kind, label: node.label, config: node.config },
  };
}

/**
 * Server edge -> canvas edge. Port ids become handle ids.
 * @example toFlowEdge(pipeline.edges[0])
 */
export function toFlowEdge(edge: PipelineEdge): PipelineFlowEdge {
  return {
    id: edge.id,
    type: 'pipeline',
    source: edge.source,
    sourceHandle: edge.sourcePort,
    target: edge.target,
    targetHandle: edge.targetPort,
  };
}

/**
 * Canvas node -> server node (drops selection, sizes and other UI fields).
 * @example fromFlowNode(node)
 */
export function fromFlowNode(node: PipelineFlowNode): PipelineNode {
  return {
    id: node.id,
    kind: node.data.kind,
    label: node.data.label,
    // Round so a save does not store 120.00000001 after a drag.
    position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
    config: node.data.config,
  };
}

/**
 * Canvas edge -> server edge.
 * WHY the fallback: React Flow types handle ids as `string | null`; our edges always set them.
 * @example fromFlowEdge(edge)
 */
export function fromFlowEdge(edge: PipelineFlowEdge): PipelineEdge {
  return {
    id: edge.id,
    source: edge.source,
    sourcePort: edge.sourceHandle ?? 'out',
    target: edge.target,
    targetPort: edge.targetHandle ?? 'in',
  };
}

/**
 * The server graph -> the editor graph.
 * @example const graph = toEditorGraph(pipeline);
 */
export function toEditorGraph(graph: PipelineGraph): EditorGraph {
  return { name: graph.name, nodes: graph.nodes.map(toFlowNode), edges: graph.edges.map(toFlowEdge) };
}

/**
 * The editor graph -> the server graph (for save and export).
 * @example http.put(url, { ...toPipelineGraph(state), baseVersion })
 */
export function toPipelineGraph(graph: EditorGraph): PipelineGraph {
  return { name: graph.name, nodes: graph.nodes.map(fromFlowNode), edges: graph.edges.map(fromFlowEdge) };
}

let lastNodes: readonly PipelineFlowNode[] | null = null;
let lastEdges: readonly PipelineFlowEdge[] | null = null;
let lastGraph: GraphLike = { nodes: [], edges: [] };

/**
 * The graph in the shape the domain checks expect, cached by array identity.
 * WHY a cache: `isValidConnection` runs on every pointer move over a handle. While nothing
 * changed, the same arrays come in, so we reuse the converted graph instead of mapping again.
 * @example checkConnection(toGraphLike(state.nodes, state.edges), attempt)
 */
export function toGraphLike(nodes: readonly PipelineFlowNode[], edges: readonly PipelineFlowEdge[]): GraphLike {
  if (nodes !== lastNodes || edges !== lastEdges) {
    lastNodes = nodes;
    lastEdges = edges;
    lastGraph = { nodes: nodes.map(fromFlowNode), edges: edges.map(fromFlowEdge) };
  }
  return lastGraph;
}

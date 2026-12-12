/**
 * WHAT   Types and helpers shared by the React Flow renderer: the node and edge types, the
 *        actions context, and the conversion from `RenderGraph` + positions to React Flow nodes.
 * WHY    Custom nodes need callbacks (select, expand, keyboard moves). Putting functions in
 *        `node.data` would make every node object new whenever a callback changes, and
 *        `memo` on the nodes would never help. A context carries the callbacks instead.
 * TOPIC  React Flow: typed custom nodes (`Node<Data, Type>`), stable node objects for memo,
 *        React context for callbacks; keeping the "plain data" model serialisable.
 * HOW    `toFlowNodes` builds node objects ONCE per graph/positions. Selection is applied
 *        afterwards by replacing only the two nodes whose `selected` flag changed, so React
 *        Flow re-renders two nodes instead of all of them.
 * TRADE-OFF  Context makes the data flow less visible than props; it is the documented React
 *        Flow way to give custom nodes access to outside state.
 * SAY IT "Node data stays plain and stable; callbacks come from context, so memoized nodes skip work."
 * SEE    apps/portal/src/features/identity-graph/renderers/flow/FlowRenderer.tsx, learn/react-flow/performance
 */
import type { IdentityNodeType } from '@atlas/domain/identity-graph';
import type { Edge, Node } from '@xyflow/react';
import { createContext } from 'react';
import type { Direction } from '../../model/keyboard-nav.ts';
import type { RenderGraph } from '../../model/render-graph.ts';

export interface IdentityNodeData extends Record<string, unknown> {
  readonly label: string;
  readonly nodeType: IdentityNodeType;
  readonly index: number;
  /** The roving tab stop: only this node's button has tabIndex 0. */
  readonly active: boolean;
  readonly isSelected: boolean;
}

export type IdentityFlowNode = Node<IdentityNodeData, IdentityNodeType>;

export interface ConfidenceEdgeData extends Record<string, unknown> {
  readonly confidence: number;
  readonly showLabel: boolean;
}

export type ConfidenceFlowEdge = Edge<ConfidenceEdgeData, 'confidence'>;

export interface FlowActions {
  readonly select: (id: string | null) => void;
  expand: ((id: string) => void) | null;
  readonly navigate: (fromIndex: number, direction: Direction) => void;
  /** Translated texts, read once by the renderer instead of once per node. */
  readonly text: {
    readonly dir: 'ltr' | 'rtl';
    /** Page language, for Intl number formats. */
    readonly language: string;
    readonly typeName: Readonly<Record<IdentityNodeType, string>>;
    expand(label: string): string;
    node(label: string, type: string): string;
  };
}

/** Callbacks for custom nodes. Null outside a FlowRenderer. */
export const FlowActionsContext = createContext<FlowActions | null>(null);

/** DOM id of a node's main button (used to move focus with the keyboard). @example nodeDomId('idn_1') */
export function nodeDomId(id: string): string {
  return `identity-node-${id}`;
}

/** Above this many links, edge labels are hidden (text is the most expensive part of SVG edges). */
export const EDGE_LABEL_LIMIT = 300;

/**
 * Builds React Flow nodes (unselected, inactive) from the render graph.
 * @example const base = toFlowNodes(graph, positions);
 */
export function toFlowNodes(graph: RenderGraph, positions: Float32Array): IdentityFlowNode[] {
  return graph.nodes.map((node, index) => ({
    id: node.id,
    type: node.type,
    position: { x: positions[index * 2] ?? 0, y: positions[index * 2 + 1] ?? 0 },
    data: { label: node.label, nodeType: node.type, index, active: false, isSelected: false },
    draggable: false,
    selectable: false,
    connectable: false,
    focusable: false,
  }));
}

/**
 * Builds React Flow edges with confidence data.
 * @example const edges = toFlowEdges(graph);
 */
export function toFlowEdges(graph: RenderGraph): ConfidenceFlowEdge[] {
  const showLabel = graph.links.length <= EDGE_LABEL_LIMIT;
  const edges: ConfidenceFlowEdge[] = [];
  for (const link of graph.links) {
    const source = graph.nodes[link.source];
    const target = graph.nodes[link.target];
    if (!source || !target) continue;
    edges.push({
      id: `${source.id}->${target.id}`,
      source: source.id,
      target: target.id,
      type: 'confidence',
      data: { confidence: link.confidence, showLabel },
      selectable: false,
      focusable: false,
    });
  }
  return edges;
}

/**
 * Marks the selected and the active (tab stop) node, copying ONLY those node objects.
 * @example const nodes = withSelection(base, selectedId, activeId);
 */
export function withSelection(
  base: IdentityFlowNode[],
  selectedId: string | null,
  activeId: string | null,
): IdentityFlowNode[] {
  return base.map((node) => {
    const isSelected = node.id === selectedId;
    const active = node.id === activeId;
    if (!isSelected && !active) return node;
    return { ...node, data: { ...node.data, isSelected, active } };
  });
}

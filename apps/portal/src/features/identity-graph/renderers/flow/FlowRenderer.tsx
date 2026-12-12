/**
 * WHAT   Renderer A: the graph as React Flow nodes and edges (DOM + SVG), with a minimap,
 *        zoom controls, fit view, search focus and keyboard navigation.
 * WHY    For a person's neighbourhood (up to a few hundred nodes) the DOM is the best
 *        choice: real buttons, real text, focus rings, screen readers and CSS for free.
 * TOPIC  React Flow: a read-only controlled flow, `nodeTypes`/`edgeTypes` at module scope,
 *        `useReactFlow` (setCenter), MiniMap, Controls, `ariaLabelConfig` for i18n,
 *        `onlyRenderVisibleElements` (virtualization for graphs); memo-friendly node data.
 * HOW    - Nodes and edges are DERIVED from the render graph with `useMemo`: React Flow is
 *          told everything is not draggable/selectable, so it never needs to send changes back.
 *        - Selection lives in the page (URL), not in React Flow; only the changed nodes get
 *          new objects (see `withSelection`).
 *        - Keyboard: arrows move to the nearest node (spatial navigation), the camera follows,
 *          and focus moves to the new node's button.
 *        - The flow sits in `dir="ltr"` (see PITFALL below); node texts use the page direction.
 * TRADE-OFF  Every node is several DOM elements and every edge an SVG path; past a few
 *        thousand nodes layout and paint cost grow too much. The canvas renderer is the answer.
 * SAY IT "React Flow is perfect for hundreds of interactive nodes; beyond that, draw on a canvas."
 * SEE    apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx, learn/react-flow/performance
 */
import '@xyflow/react/dist/style.css';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useFocusNode } from '../../hooks/useFocusNode.ts';
import { useThemeColors } from '../../hooks/useThemeColors.ts';
import { nextNodeInDirection, type Direction } from '../../model/keyboard-nav.ts';
import { NODE_STYLE } from '../../model/node-style.ts';
import type { GraphRendererProps } from '../types.ts';
import { ConfidenceEdge } from './ConfidenceEdge.tsx';
import {
  FlowActionsContext,
  nodeDomId,
  toFlowEdges,
  toFlowNodes,
  withSelection,
  type ConfidenceFlowEdge,
  type FlowActions,
  type IdentityFlowNode,
} from './flow-model.ts';
import { IdentifierFlowNode, PersonFlowNode } from './IdentityFlowNode.tsx';

// PITFALL: defining nodeTypes inside the component makes a new object each render, and React
// Flow then remounts EVERY node. Module scope = created once.
const nodeTypes = {
  person: PersonFlowNode,
  email: IdentifierFlowNode,
  phone: IdentifierFlowNode,
  device: IdentifierFlowNode,
  cookie: IdentifierFlowNode,
  loyaltyId: IdentifierFlowNode,
} satisfies NodeTypes;

const edgeTypes = { confidence: ConfidenceEdge } satisfies EdgeTypes;

/** Positions are node CENTRES (same as the canvas renderer and the layouts). */
const NODE_ORIGIN: [number, number] = [0.5, 0.5];

// PITFALL: in React Flow 13 a bare number is PIXELS (0.2 floors to 0 px). Give a unit.
const FIT_VIEW_OPTIONS = { padding: '10%' } as const;

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function FlowCanvas({
  graph,
  positions,
  selectedId,
  onSelect,
  onExpand,
  focusRequest,
  label,
  virtualize,
}: GraphRendererProps) {
  const { t, i18n } = useTranslation('identity-graph');
  const flow = useReactFlow<IdentityFlowNode, ConfidenceFlowEdge>();
  const colors = useThemeColors();

  const base = useMemo(() => toFlowNodes(graph, positions), [graph, positions]);
  const edges = useMemo(() => toFlowEdges(graph), [graph]);
  // The roving tab stop: the selected node, else the first one (the root person).
  const activeId = selectedId ?? graph.nodes[0]?.id ?? null;
  const nodes = useMemo(() => withSelection(base, selectedId, activeId), [base, selectedId, activeId]);

  const focusAfterSelect = useRef<string | null>(null);

  const centreOn = useCallback(
    (index: number) => {
      const x = positions[index * 2];
      const y = positions[index * 2 + 1];
      if (x === undefined || y === undefined) return;
      void flow.setCenter(x, y, { zoom: Math.max(flow.getZoom(), 0.9), duration: prefersReducedMotion() ? 0 : 250 });
    },
    [flow, positions],
  );

  const navigate = useCallback(
    (fromIndex: number, direction: Direction) => {
      const next = nextNodeInDirection(positions, graph.nodes.length, fromIndex, direction);
      const node = next === null ? undefined : graph.nodes[next];
      if (next === null || !node) return;
      focusAfterSelect.current = node.id;
      onSelect(node.id);
      centreOn(next);
    },
    [positions, graph, onSelect, centreOn],
  );

  // Move DOM focus to the node that keyboard navigation selected.
  useEffect(() => {
    if (focusAfterSelect.current === null || focusAfterSelect.current !== selectedId) return;
    focusAfterSelect.current = null;
    document.getElementById(nodeDomId(selectedId))?.focus({ preventScroll: true });
  }, [selectedId, nodes]);

  // "Focus this node" requests from the page (search, details panel).
  // PITFALL: wait until React Flow has measured the nodes. Before that, the first automatic
  // `fitView` has not run yet, and when it runs it would throw our camera move away.
  const nodesInitialized = useNodesInitialized();
  useFocusNode({ request: focusRequest, graph, positions, ready: nodesInitialized, onFocus: centreOn });

  const typeName = useMemo(
    () => ({
      person: t('nodeType.person'),
      email: t('nodeType.email'),
      phone: t('nodeType.phone'),
      device: t('nodeType.device'),
      cookie: t('nodeType.cookie'),
      loyaltyId: t('nodeType.loyaltyId'),
    }),
    [t],
  );

  const actions = useMemo<FlowActions>(
    () => ({
      select: onSelect,
      expand: onExpand ?? null,
      navigate,
      text: {
        dir: i18n.dir(),
        language: i18n.language,
        typeName,
        expand: (nodeLabel) => t('node.expand', { label: nodeLabel }),
      },
    }),
    [onSelect, onExpand, navigate, i18n, typeName, t],
  );

  const ariaLabelConfig = useMemo(
    () => ({
      'controls.ariaLabel': t('controls.label'),
      'controls.zoomIn.ariaLabel': t('controls.zoomIn'),
      'controls.zoomOut.ariaLabel': t('controls.zoomOut'),
      'controls.fitView.ariaLabel': t('controls.fit'),
      'minimap.ariaLabel': t('controls.minimap'),
    }),
    [t],
  );

  return (
    <FlowActionsContext value={actions}>
      {/* PITFALL: React Flow positions nodes with absolute positioning and transforms from the
          left edge. Inside a right-to-left page that breaks, so the canvas area stays LTR. */}
      <div dir="ltr" role="group" aria-label={label} className="h-full min-h-80 w-full">
        <ReactFlow<IdentityFlowNode, ConfidenceFlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodeOrigin={NODE_ORIGIN}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          minZoom={0.05}
          maxZoom={2.5}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          deleteKeyCode={null}
          onlyRenderVisibleElements={virtualize ?? false}
          onPaneClick={() => onSelect(null)}
          forceColorMode={colors.dark ? 'dark' : 'light'}
          ariaLabelConfig={ariaLabelConfig}
        >
          <Background gap={24} />
          <MiniMap<IdentityFlowNode> pannable zoomable nodeColor={(node) => NODE_STYLE[node.type].color} />
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>
      </div>
    </FlowActionsContext>
  );
}

/**
 * The React Flow graph renderer (implements `GraphRendererProps`).
 * WHY the provider: `useReactFlow` (for setCenter) only works inside a ReactFlowProvider.
 * @example <FlowRenderer graph={rg} positions={pos} selectedId={id} onSelect={setId} label="Identity graph" />
 */
export function FlowRenderer(props: GraphRendererProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvas {...props} />
    </ReactFlowProvider>
  );
}

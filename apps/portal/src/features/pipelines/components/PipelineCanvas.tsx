/**
 * WHAT   The React Flow canvas: a CONTROLLED flow wired to the editor store, with custom node
 *        and edge types, connection validation, drop-from-palette, minimap, controls and a snap grid.
 * WHY    This is the heart of the feature: the place where React Flow meets our state.
 * TOPIC  React Flow: controlled flow; `nodeTypes`/`edgeTypes` at module scope; `isValidConnection`;
 *        `onDelete`; drag and drop with `screenToFlowPosition`; accessibility labels; performance.
 * HOW    - `nodes`/`edges` come from the store, and every change goes back through store actions
 *          (`onNodesChange`, `onEdgesChange`, `onConnect`, `onDelete`). React Flow never owns the state.
 *        - The component subscribes with `useShallow` to exactly the fields it passes on. Actions
 *          are stable, so their props never change identity.
 *        - Palette drop: the palette puts the kind in `dataTransfer`; here `screenToFlowPosition`
 *          turns the mouse point into canvas coordinates (it accounts for pan and zoom).
 *        - `ariaLabelConfig` translates React Flow's own screen-reader texts and control labels.
 * TRADE-OFF  This component re-renders whenever `nodes` changes (every drag frame). That is
 *        expected: React Flow needs the new array. Cost stays low because nodes are memoised
 *        and the panels around the canvas subscribe to other slices.
 * SAY IT "Controlled React Flow: nodes come from my store, changes go back as actions, and nodeTypes is a module constant."
 * SEE    apps/portal/src/features/pipelines/store.ts, learn/react-flow/controlled-flow, learn/react-flow/performance
 */
import '@xyflow/react/dist/style.css';
import { getNodeKindSpec, isNodeKind } from '@atlas/domain/pipelines';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type AriaLabelConfig,
  type EdgeTypes,
  type NodeTypes,
  type OnConnectEnd,
} from '@xyflow/react';
import { useMemo, useRef, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { INITIAL_FIT_VIEW_OPTIONS } from '../model/fit-view.ts';
import { NODE_KIND_MIME, type PipelineFlowEdge, type PipelineFlowNode } from '../model/flow-types.ts';
import { CATEGORY_MINIMAP_COLOR } from '../registry/presentation.ts';
import { useEditorStore } from '../store.ts';
import { ConnectionLine } from './ConnectionLine.tsx';
import { PipelineEdge } from './edges/PipelineEdge.tsx';
import { PipelineNode } from './nodes/PipelineNode.tsx';

// PITFALL: these objects MUST live at module scope (or be memoised). A new object on each render
// makes React Flow think the node types changed, so it unmounts and remounts every node (and warns).
const nodeTypes: NodeTypes = { pipeline: PipelineNode };
const edgeTypes: EdgeTypes = { pipeline: PipelineEdge };
const SNAP_GRID: [number, number] = [16, 16];
const DELETE_KEYS = ['Delete', 'Backspace'];

const minimapColor = (node: PipelineFlowNode) => CATEGORY_MINIMAP_COLOR[getNodeKindSpec(node.data.kind).category];

/**
 * The pipeline canvas. Must be rendered inside `ReactFlowProvider` and `EditorStoreProvider`.
 * @example <PipelineCanvas onDropKind={(kind, position) => addNode(kind, label, position)} />
 */
export function PipelineCanvas({
  onDropKind,
}: {
  onDropKind: (kind: string, position: { x: number; y: number }) => void;
}) {
  const { t } = useTranslation('pipelines');
  const { screenToFlowPosition } = useReactFlow();
  // useShallow: re-render only when one of these fields changes, not on any store update.
  const { nodes, edges, readOnly, actions } = useEditorStore(
    useShallow((s) => ({ nodes: s.nodes, edges: s.edges, readOnly: s.readOnly, actions: s.actions })),
  );

  // WHY useMemo: a new object each render would make React Flow update its options store needlessly.
  const ariaLabelConfig = useMemo<Partial<AriaLabelConfig>>(
    () => ({
      'node.a11yDescription.default': t('a11y.nodeDescription'),
      'node.a11yDescription.keyboardDisabled': t('a11y.nodeDescriptionReadOnly'),
      'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) =>
        t('a11y.nodeMoved', { direction: t(`a11y.directions.${direction}`), x, y }),
      'edge.a11yDescription.default': t('a11y.edgeDescription'),
      'controls.ariaLabel': t('a11y.controls'),
      'controls.zoomIn.ariaLabel': t('a11y.zoomIn'),
      'controls.zoomOut.ariaLabel': t('a11y.zoomOut'),
      'controls.fitView.ariaLabel': t('a11y.fitView'),
      'controls.interactive.ariaLabel': t('a11y.interactive'),
      'minimap.ariaLabel': t('a11y.minimap'),
      'handle.ariaLabel': t('a11y.handle'),
    }),
    [t],
  );

  // React Flow does not call onConnect for a refused drop, so we explain it here (also for screen readers).
  const onConnectEnd: OnConnectEnd = (_event, state) => {
    // Only a drop ON a handle that was refused has isValid === false (null means "dropped on empty space").
    if (state.isValid !== false) return;
    const { fromNode, fromHandle, toNode, toHandle } = state;
    if (!toNode || !toHandle) return;
    // The user may drag from an input back to an output; then the ends swap.
    const backwards = fromHandle.type === 'target';
    actions.explainConnection({
      source: backwards ? toNode.id : fromNode.id,
      sourcePort: (backwards ? toHandle.id : fromHandle.id) ?? null,
      target: backwards ? fromNode.id : toNode.id,
      targetPort: (backwards ? fromHandle.id : toHandle.id) ?? null,
    });
  };

  // PITFALL: deleting the focused node removes the focused element, so focus falls to <body>.
  // A keyboard user is then outside the editor: Ctrl+Z (scoped to the editor) does nothing
  // and Tab starts again from the top of the page. Move focus back onto the canvas instead.
  const wrapperRef = useRef<HTMLDivElement>(null);
  const onDelete: typeof actions.onDelete = (params) => {
    actions.onDelete(params);
    requestAnimationFrame(() => {
      const wrapper = wrapperRef.current;
      if (wrapper && !wrapper.contains(document.activeElement)) wrapper.focus();
    });
  };

  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes(NODE_KIND_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const onDrop = (event: DragEvent) => {
    const kind = event.dataTransfer.getData(NODE_KIND_MIME);
    if (!isNodeKind(kind)) return;
    event.preventDefault();
    onDropKind(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: true }));
  };

  return (
    <ReactFlow<PipelineFlowNode, PipelineFlowEdge>
      ref={wrapperRef}
      // -1: focusable from code (after a delete), but not an extra Tab stop.
      tabIndex={-1}
      aria-label={t('canvas.label')}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={actions.onNodesChange}
      onEdgesChange={actions.onEdgesChange}
      onConnect={actions.onConnect}
      onConnectEnd={onConnectEnd}
      onDelete={onDelete}
      isValidConnection={actions.isValidConnection}
      connectionLineComponent={ConnectionLine}
      defaultEdgeOptions={{ type: 'pipeline' }}
      onDragOver={onDragOver}
      onDrop={onDrop}
      nodesDraggable={!readOnly}
      nodesConnectable={!readOnly}
      edgesReconnectable={false}
      deleteKeyCode={readOnly ? null : DELETE_KEYS}
      snapToGrid
      snapGrid={SNAP_GRID}
      fitView
      fitViewOptions={INITIAL_FIT_VIEW_OPTIONS}
      minZoom={0.25}
      maxZoom={2}
      ariaLabelConfig={ariaLabelConfig}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
      <MiniMap<PipelineFlowNode> pannable zoomable nodeColor={minimapColor} nodeStrokeWidth={2} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

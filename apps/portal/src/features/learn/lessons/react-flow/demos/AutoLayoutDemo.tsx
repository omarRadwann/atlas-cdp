/**
 * WHAT   Demo: automatic layout with dagre. Scramble the nodes, then lay them out top-to-bottom
 *        or left-to-right, and the view fits itself to the result.
 * WHY    Users add nodes anywhere. A layout button turns a messy canvas into a readable one.
 * TOPIC  React Flow + `@dagrejs/dagre`; `useReactFlow().fitView`; `ReactFlowProvider`.
 * HOW    `layoutWithDagre(nodes, edges, direction)` is a pure function: it copies the graph into
 *        a dagre graph (with each node's size), runs `layout`, and maps dagre's CENTER points
 *        back to React Flow's TOP-LEFT positions. Handles move to Bottom/Top or Right/Left.
 *        `fitView` must run inside the React Flow store, so the toolbar sits under a
 *        `ReactFlowProvider` that wraps both the toolbar and the canvas.
 * TRADE-OFF  dagre is a layered layout for directed graphs (good for pipelines). For networks
 *        without a direction (the identity graph) a force layout fits better.
 * SAY IT "Layout is a pure function from graph to positions; React Flow only renders them."
 * SEE    learn/react-flow/auto-layout, learn/patterns/strategy
 */
import { Button } from '@atlas/ui';
import { Graph, layout, type EdgeLabel, type GraphLabel, type NodeLabel } from '@dagrejs/dagre';
import {
  Background,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { useState } from 'react';
import { FlowFrame, Status } from './kit.tsx';

type FlowNode = Node<{ label: string }>;
type Direction = 'TB' | 'LR';

const NODE_WIDTH = 150;
const NODE_HEIGHT = 40;

/**
 * Returns new nodes with positions computed by dagre (does not mutate the input).
 * @example const laidOut = layoutWithDagre(nodes, edges, 'LR');
 */
function layoutWithDagre(nodes: readonly FlowNode[], edges: readonly Edge[], direction: Direction): FlowNode[] {
  // WHY the type arguments: without them dagre's labels are `any`.
  const graph = new Graph<GraphLabel, NodeLabel, EdgeLabel>();
  graph.setGraph({ rankdir: direction, nodesep: 30, ranksep: 60 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const node of nodes) graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  for (const edge of edges) graph.setEdge(edge.source, edge.target);
  layout(graph);

  const horizontal = direction === 'LR';
  return nodes.map((node) => {
    const point = graph.node(node.id);
    // PITFALL: dagre gives the CENTER of a node; React Flow wants the TOP-LEFT corner.
    const x = (point.x ?? 0) - NODE_WIDTH / 2;
    const y = (point.y ?? 0) - NODE_HEIGHT / 2;
    return {
      ...node,
      position: { x, y },
      sourcePosition: horizontal ? Position.Right : Position.Bottom,
      targetPosition: horizontal ? Position.Left : Position.Top,
    };
  });
}

const labels = ['Web', 'App', 'Merge', 'Clean', 'Score', 'Segment', 'CRM', 'Ads', 'Email'];
const initialNodes: FlowNode[] = labels.map((label, index) => ({
  id: label,
  position: { x: (index * 97) % 420, y: (index * 53) % 260 },
  data: { label },
  style: { width: NODE_WIDTH },
}));
const initialEdges: Edge[] = [
  ['Web', 'Merge'],
  ['App', 'Merge'],
  ['Merge', 'Clean'],
  ['Clean', 'Score'],
  ['Score', 'Segment'],
  ['Segment', 'CRM'],
  ['Segment', 'Ads'],
  ['Segment', 'Email'],
].map(([source = '', target = '']) => ({ id: `${source}-${target}`, source, target }));

function LayoutPlayground() {
  const [nodes, setNodes] = useState<FlowNode[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>(initialEdges);
  const [direction, setDirection] = useState<Direction | null>(null);
  // Works here because this component is inside <ReactFlowProvider>.
  const { fitView } = useReactFlow<FlowNode>();

  const onNodesChange: OnNodesChange<FlowNode> = (changes) => setNodes((current) => changes.applyTo(current));
  const onEdgesChange: OnEdgesChange = (changes) => setEdges((current) => changes.applyTo(current));

  function applyLayout(next: Direction) {
    setNodes((current) => layoutWithDagre(current, edges, next));
    setDirection(next);
    // fitView is queued until the new positions are rendered and measured.
    void fitView({ duration: 300 });
  }

  function scramble() {
    setNodes((current) =>
      current.map((node) => ({ ...node, position: { x: Math.random() * 420, y: Math.random() * 260 } })),
    );
    setDirection(null);
  }

  function addNode() {
    const id = `New ${String(nodes.length - labels.length + 1)}`;
    setNodes((current) => [
      ...current,
      { id, position: { x: 10, y: 10 }, data: { label: id }, style: { width: NODE_WIDTH } },
    ]);
    setEdges((current) => [...current, { id: `Score-${id}`, source: 'Score', target: id }]);
    setDirection(null);
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          aria-pressed={direction === 'TB'}
          variant={direction === 'TB' ? 'primary' : 'outline'}
          onClick={() => applyLayout('TB')}
        >
          Layout top → bottom
        </Button>
        <Button
          size="sm"
          aria-pressed={direction === 'LR'}
          variant={direction === 'LR' ? 'primary' : 'outline'}
          onClick={() => applyLayout('LR')}
        >
          Layout left → right
        </Button>
        <Button size="sm" variant="outline" onClick={scramble}>
          Scramble
        </Button>
        <Button size="sm" variant="outline" onClick={addNode}>
          Add a node after Score
        </Button>
      </div>
      <FlowFrame label="Auto layout canvas">
        <ReactFlow<FlowNode>
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          fitView
        >
          <Background />
        </ReactFlow>
      </FlowFrame>
      <Status>
        {direction ? `Laid out with dagre, direction ${direction}.` : 'Positions are manual (messy). Pick a layout.'}
      </Status>
    </div>
  );
}

/** The auto layout demo. @example <AutoLayoutDemo /> */
export default function AutoLayoutDemo() {
  // The provider lifts the flow's store above the toolbar, so the toolbar can call fitView.
  return (
    <ReactFlowProvider>
      <LayoutPlayground />
    </ReactFlowProvider>
  );
}

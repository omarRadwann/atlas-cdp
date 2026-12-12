/**
 * WHAT   Demo: connection validation. `isValidConnection` refuses self-loops, duplicates and
 *        cycles while the user drags; a switch turns the rules off so you can see the damage.
 * WHY    A pipeline with a cycle can never run. The cheapest place to stop a bad edge is at the
 *        moment the user tries to draw it.
 * TOPIC  React Flow: `isValidConnection`; graph algorithms from `@atlas/domain`
 *        (`buildAdjacency`, `wouldCreateCycle`, `topologicalSort`); results as a discriminated union.
 * HOW    `validateConnection` is a pure function that returns `{ ok: true }` or
 *        `{ ok: false, reason }`. The canvas uses it during drags (the handle turns red), and the
 *        keyboard "Try to connect" button uses the SAME function, so both paths obey one rule.
 *        Below the canvas, `topologicalSort` shows the run order, or says there is a cycle.
 * TRADE-OFF  Checking for a cycle walks the graph on every pointer move over a handle. That is
 *        fine for hundreds of nodes; for huge graphs you would cache the adjacency map.
 * SAY IT "Validate connections with one pure function used by both the drag and the keyboard path."
 * SEE    packages/domain/src/graph/graph.ts, learn/react-flow/connection-validation
 */
import { Button } from '@atlas/ui';
import { buildAdjacency, topologicalSort, wouldCreateCycle } from '@atlas/domain';
import {
  Background,
  ReactFlow,
  addEdge,
  type Connection,
  type Edge,
  type Node,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { useState } from 'react';
import { LabeledSwitch } from '../../../components/index.ts';
import { FlowFrame, NodePicker, Status } from './kit.tsx';

type FlowNode = Node<{ label: string }>;
type Check = { ok: true } | { ok: false; reason: string };

/**
 * The single connection rule used by the canvas and by the keyboard path.
 * @example validateConnection({ source: 'a', target: 'a' }, edges) // { ok: false, reason: '...' }
 */
function validateConnection(
  connection: { source: string; target: string },
  nodes: readonly FlowNode[],
  edges: readonly Edge[],
): Check {
  const { source, target } = connection;
  if (source === target) return { ok: false, reason: 'A node cannot connect to itself.' };
  if (edges.some((edge) => edge.source === source && edge.target === target))
    return { ok: false, reason: 'These two nodes are already connected.' };
  const adjacency = buildAdjacency(
    nodes.map((node) => node.id),
    edges,
  );
  if (wouldCreateCycle(adjacency, source, target))
    return { ok: false, reason: `${target} already leads to ${source}, so this edge would make a cycle.` };
  return { ok: true };
}

const initialNodes: FlowNode[] = [
  { id: 'A', type: 'input', position: { x: 0, y: 0 }, data: { label: 'A: Web events' } },
  { id: 'B', position: { x: 0, y: 100 }, data: { label: 'B: Clean' } },
  { id: 'C', position: { x: 200, y: 160 }, data: { label: 'C: Enrich' } },
  { id: 'D', position: { x: 0, y: 220 }, data: { label: 'D: Score' } },
  { id: 'E', type: 'output', position: { x: 200, y: 300 }, data: { label: 'E: Ad audience' } },
];
const initialEdges: Edge[] = [
  { id: 'A-B', source: 'A', target: 'B' },
  { id: 'B-C', source: 'B', target: 'C' },
  { id: 'C-D', source: 'C', target: 'D' },
];

/** The connection validation demo. @example <ConnectionValidationDemo /> */
export default function ConnectionValidationDemo() {
  const [nodes, setNodes] = useState<FlowNode[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>(initialEdges);
  const [enabled, setEnabled] = useState(true);
  const [from, setFrom] = useState('D');
  const [to, setTo] = useState('B');
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const onNodesChange: OnNodesChange<FlowNode> = (changes) => setNodes((current) => changes.applyTo(current));
  const onEdgesChange: OnEdgesChange = (changes) => setEdges((current) => changes.applyTo(current));
  const onConnect = (connection: Connection) => setEdges((current) => addEdge(connection, current));

  function tryConnect() {
    const result = enabled ? validateConnection({ source: from, target: to }, nodes, edges) : ({ ok: true } as const);
    if (result.ok) {
      onConnect({ source: from, target: to, sourceHandle: null, targetHandle: null });
      setMessage({ text: `Added ${from} → ${to}.`, ok: true });
    } else {
      // Narrowing: inside this branch TypeScript knows `reason` exists.
      setMessage({ text: `Refused: ${result.reason}`, ok: false });
    }
  }

  const order = topologicalSort(
    buildAdjacency(
      nodes.map((node) => node.id),
      edges,
    ),
  );
  const options = nodes.map((node) => ({ value: node.id, label: node.data.label }));

  return (
    <div className="grid gap-3">
      <LabeledSwitch
        label="Validation on"
        hint="Off: any edge is allowed, including D → B, which closes a loop B → C → D → B."
        checked={enabled}
        onCheckedChange={setEnabled}
      />
      <div className="flex flex-wrap items-end gap-2">
        <NodePicker label="From" value={from} options={options} onChange={setFrom} />
        <NodePicker label="To" value={to} options={options} onChange={setTo} />
        <Button size="sm" onClick={tryConnect}>
          Try to connect
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setEdges(initialEdges);
            setMessage(null);
          }}
        >
          Reset edges
        </Button>
      </div>
      <Status tone={message === null ? 'neutral' : message.ok ? 'success' : 'danger'}>
        {message?.text ?? 'Drag from a handle to another node, or use the pickers above.'}
      </Status>
      <FlowFrame label="Connection validation canvas">
        <ReactFlow<FlowNode>
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          // Called while the user drags; returning false paints the target handle as invalid.
          isValidConnection={(connection) => !enabled || validateConnection(connection, nodes, edges).ok}
          fitView
        >
          <Background />
        </ReactFlow>
      </FlowFrame>
      <Status tone={order.ok ? 'success' : 'danger'}>
        {order.ok
          ? `Run order: ${order.value.join(' → ')}`
          : `Cycle found: no run order exists. Stuck nodes: ${order.error.remaining.join(', ')}.`}
      </Status>
    </div>
  );
}

/**
 * WHAT   Demo: three custom node types (source, transform, destination) with typed data,
 *        their own handles, and an input inside a node that edits the node's data.
 * WHY    Real canvases (like Atlas pipelines) need nodes that look and behave by kind.
 * TOPIC  React Flow: `nodeTypes`, `Handle`, `Position`, `NodeProps<T>`, `updateNodeData`, `nodrag`.
 * HOW    Each node kind is a typed `Node<Data, 'kind'>`; the union `PipelineNode` is what the
 *        canvas holds. `nodeTypes` maps the `type` string to a component and is defined ONCE,
 *        outside any component. A source has only an output handle, a destination only an
 *        input handle, so wrong connections are impossible by shape.
 *        The number input calls `updateNodeData`, which sends a data change to `onNodesChange`.
 * TRADE-OFF  Nodes that edit their own data are handy, but the data change still flows through
 *        the parent state (controlled), so every keystroke re-renders the flow.
 * SAY IT "nodeTypes maps a type string to a component; handles decide where edges can attach."
 * SEE    learn/react-flow/custom-nodes-and-handles
 */
import { Badge, Button } from '@atlas/ui';
import {
  Background,
  Handle,
  Position,
  ReactFlow,
  addEdge,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { memo, useId, useState } from 'react';
import { FlowFrame, NodePicker, Status } from './kit.tsx';

type SourceNode = Node<{ label: string }, 'source'>;
type TransformNode = Node<{ label: string; minSpend: number }, 'transform'>;
type DestinationNode = Node<{ label: string }, 'destination'>;
type PipelineNode = SourceNode | TransformNode | DestinationNode;

const shell = 'grid min-w-36 gap-1 rounded-md border-2 bg-surface px-3 py-2 text-xs shadow-sm';

const SourceNodeView = memo(function SourceNodeView({ data, selected }: NodeProps<SourceNode>) {
  return (
    <div className={shell} style={{ borderColor: selected ? 'var(--color-primary)' : 'var(--color-success)' }}>
      <Badge tone="success" className="justify-self-start">
        source
      </Badge>
      <span className="text-sm font-medium">{data.label}</span>
      {/* Output only: a source never receives data. */}
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
});

const TransformNodeView = memo(function TransformNodeView({ id, data, selected }: NodeProps<TransformNode>) {
  const { updateNodeData } = useReactFlow<PipelineNode>();
  const inputId = useId();
  return (
    <div className={shell} style={{ borderColor: selected ? 'var(--color-primary)' : 'var(--color-warning)' }}>
      <Handle type="target" position={Position.Left} id="in" />
      <Badge tone="warning" className="justify-self-start">
        transform
      </Badge>
      <span className="text-sm font-medium">{data.label}</span>
      <label htmlFor={inputId} className="text-muted-foreground">
        Minimum spend
      </label>
      {/* PITFALL: without the "nodrag" class, pressing in the input starts a node drag. */}
      <input
        id={inputId}
        className="nodrag w-24 rounded-sm border bg-background px-1 py-0.5"
        type="number"
        min={0}
        step={50}
        value={data.minSpend}
        onChange={(event) => updateNodeData(id, { minSpend: Number(event.target.value) })}
      />
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
});

const DestinationNodeView = memo(function DestinationNodeView({ data, selected }: NodeProps<DestinationNode>) {
  return (
    <div className={shell} style={{ borderColor: selected ? 'var(--color-primary)' : 'var(--color-danger)' }}>
      <Handle type="target" position={Position.Left} id="in" />
      <Badge tone="danger" className="justify-self-start">
        destination
      </Badge>
      <span className="text-sm font-medium">{data.label}</span>
    </div>
  );
});

// Defined once at module level, so its identity never changes.
// PITFALL: defining this object inside the component remounts every node on each render.
const nodeTypes = {
  source: SourceNodeView,
  transform: TransformNodeView,
  destination: DestinationNodeView,
} satisfies NodeTypes;

const initialNodes: PipelineNode[] = [
  { id: 'web', type: 'source', position: { x: 0, y: 40 }, data: { label: 'Web events' } },
  { id: 'filter', type: 'transform', position: { x: 230, y: 0 }, data: { label: 'Big spenders', minSpend: 500 } },
  { id: 'crm', type: 'destination', position: { x: 480, y: 60 }, data: { label: 'CRM' } },
];

/** The custom nodes demo. @example <CustomNodesDemo /> */
export default function CustomNodesDemo() {
  const [nodes, setNodes] = useState<PipelineNode[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>([
    { id: 'web-filter', source: 'web', sourceHandle: 'out', target: 'filter', targetHandle: 'in' },
  ]);
  const [from, setFrom] = useState('filter');
  const [to, setTo] = useState('crm');
  const [message, setMessage] = useState('');

  const onNodesChange: OnNodesChange<PipelineNode> = (changes) => setNodes((current) => changes.applyTo(current));
  const onEdgesChange: OnEdgesChange = (changes) => setEdges((current) => changes.applyTo(current));
  const onConnect = (connection: Connection) => setEdges((current) => addEdge(connection, current));

  function connectByKeyboard() {
    const source = nodes.find((node) => node.id === from);
    const target = nodes.find((node) => node.id === to);
    // The keyboard path must respect the same shape rules as the handles.
    if (!source || !target || source.type === 'destination' || target.type === 'source' || source.id === target.id) {
      setMessage(`Cannot connect ${from} to ${to}: a source has no input and a destination has no output.`);
      return;
    }
    onConnect({ source: from, sourceHandle: 'out', target: to, targetHandle: 'in' });
    setMessage(`Connected ${from} to ${to}.`);
  }

  function addTransform() {
    const id = `t${Date.now().toString(36)}`;
    setNodes((current) => [
      ...current,
      { id, type: 'transform', position: { x: 230, y: 160 }, data: { label: 'New filter', minSpend: 0 } },
    ]);
  }

  const selected = nodes.find((node) => node.selected);
  const options = nodes.map((node) => ({ value: node.id, label: `${node.data.label} (${node.type})` }));

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <Button size="sm" onClick={addTransform}>
          Add transform node
        </Button>
        <NodePicker label="Connect from" value={from} options={options} onChange={setFrom} />
        <NodePicker label="to" value={to} options={options} onChange={setTo} />
        <Button size="sm" variant="outline" onClick={connectByKeyboard}>
          Connect
        </Button>
      </div>
      <FlowFrame label="Custom nodes canvas">
        <ReactFlow<PipelineNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background />
        </ReactFlow>
      </FlowFrame>
      <Status tone={message.startsWith('Cannot') ? 'danger' : 'neutral'}>{message}</Status>
      <div>
        <p className="text-sm font-medium">Selected node (click one, or Tab to it and press Enter)</p>
        <pre className="rounded-md bg-muted p-2 text-xs" dir="ltr">
          {selected
            ? JSON.stringify({ id: selected.id, type: selected.type, data: selected.data }, null, 1)
            : 'Nothing selected.'}
        </pre>
      </div>
    </div>
  );
}

/**
 * WHAT   Demo: a controlled React Flow canvas. Nodes and edges live in OUR state; the canvas only
 *        proposes changes, and we decide which ones to apply.
 * WHY    Controlled state is what makes save, undo, validation and sync with a store possible.
 * TOPIC  React Flow 13: `onNodesChange` receives a `NodeChangeset`; `changes.applyTo(nodes)`.
 * HOW    `onNodesChange(changes)` -> log the change types -> optionally drop position changes
 *        (the "lock" switch) -> `setNodes((nodes) => changes.applyTo(nodes))`.
 *        Buttons change the state directly, and the canvas follows: state is the single source.
 * TRADE-OFF  Controlled flows re-render the parent on every drag frame. Uncontrolled flows
 *        (`defaultNodes`) are lighter, but you cannot easily read, save or undo their state.
 * SAY IT "In a controlled flow the canvas proposes changes and my state decides."
 * SEE    learn/react-flow/controlled-flow
 */
import { Button } from '@atlas/ui';
import {
  Background,
  Controls,
  NodeChangeset,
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

type DemoNode = Node<{ label: string }>;

const initialNodes: DemoNode[] = [
  { id: 'n1', position: { x: 0, y: 0 }, data: { label: 'Web events' } },
  { id: 'n2', position: { x: 220, y: 80 }, data: { label: 'Filter: bought' } },
  { id: 'n3', position: { x: 440, y: 0 }, data: { label: 'Email tool' } },
];
const initialEdges: Edge[] = [{ id: 'n1-n2', source: 'n1', target: 'n2' }];

/** The controlled-flow demo. @example <ControlledFlowDemo /> */
export default function ControlledFlowDemo() {
  const [nodes, setNodes] = useState<DemoNode[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>(initialEdges);
  const [locked, setLocked] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [from, setFrom] = useState<string>('n2');
  const [to, setTo] = useState<string>('n3');

  const onNodesChange: OnNodesChange<DemoNode> = (changes) => {
    const all = changes.toArray();
    setLog((previous) => [all.map((change) => `${change.type}(${change.id})`).join(', '), ...previous].slice(0, 6));
    // We are in control: build a new changeset without the moves when the canvas is "locked".
    const accepted = locked ? new NodeChangeset<DemoNode>(all.filter((change) => change.type !== 'position')) : changes;
    setNodes((current) => accepted.applyTo(current));
  };
  const onEdgesChange: OnEdgesChange = (changes) => setEdges((current) => changes.applyTo(current));
  const onConnect = (connection: Connection) => setEdges((current) => addEdge(connection, current));

  function addNode() {
    const id = `n${String(nodes.length + 1)}-${Date.now().toString(36)}`;
    setNodes((current) => [
      ...current,
      { id, position: { x: 40 * current.length, y: 180 }, data: { label: `Step ${String(current.length + 1)}` } },
    ]);
  }

  function nudgeFirst() {
    // A state change from outside the canvas: React Flow simply renders the new position.
    setNodes((current) =>
      current.map((node, index) =>
        index === 0 ? { ...node, position: { x: node.position.x + 40, y: node.position.y } } : node,
      ),
    );
  }

  const options = nodes.map((node) => ({ value: node.id, label: node.data.label }));

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <Button size="sm" onClick={addNode}>
          Add node
        </Button>
        <Button size="sm" variant="outline" onClick={nudgeFirst}>
          Move first node 40px right
        </Button>
        <NodePicker label="Connect from" value={from} options={options} onChange={setFrom} />
        <NodePicker label="to" value={to} options={options} onChange={setTo} />
        <Button
          size="sm"
          variant="outline"
          disabled={from === to}
          onClick={() => onConnect({ source: from, target: to, sourceHandle: null, targetHandle: null })}
        >
          Connect
        </Button>
      </div>
      <LabeledSwitch
        label="Lock positions (drop every position change)"
        hint="Try to drag a node while this is on. The canvas proposes the move; our state refuses it."
        checked={locked}
        onCheckedChange={setLocked}
      />
      <FlowFrame label="Controlled flow canvas">
        <ReactFlow<DemoNode>
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background />
          <Controls />
        </ReactFlow>
      </FlowFrame>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium">Last changesets from the canvas (newest first)</p>
          <ol className="font-mono text-xs text-muted-foreground" dir="ltr">
            {log.length === 0 ? <li>Drag, select or connect something.</li> : null}
            {log.map((line, index) => (
              <li key={`${String(index)}-${line}`} className="truncate">
                {line}
              </li>
            ))}
          </ol>
        </div>
        <div>
          <p className="text-sm font-medium">Our state (the single source of truth)</p>
          <pre
            className="max-h-40 overflow-auto rounded-md bg-muted p-2 text-xs"
            dir="ltr"
            tabIndex={0}
            role="region"
            aria-label="Node state as JSON"
          >
            {JSON.stringify(
              nodes.map((node) => ({
                id: node.id,
                x: Math.round(node.position.x),
                y: Math.round(node.position.y),
                selected: node.selected ?? false,
              })),
              null,
              1,
            )}
          </pre>
        </div>
      </div>
      <Status>
        {nodes.length} nodes, {edges.length} edges{locked ? ' — positions are locked by our state.' : '.'}
      </Status>
    </div>
  );
}

/**
 * WHAT   Lesson: custom node types, typed node data, and handles.
 * WHY    A pipeline has sources, transforms and destinations that look and connect differently.
 * TOPIC  React Flow: `nodeTypes`, `NodeProps<T>`, `Handle`, `Position`, `updateNodeData`,
 *        the `nodrag` class; TypeScript discriminated unions for node kinds.
 * HOW    The demo registers three node components in a module-level `nodeTypes` object. Each
 *        kind has only the handles it needs, so a destination cannot be a source by shape.
 * TRADE-OFF  The registry is a plain object (open for new kinds without touching the canvas),
 *        but the union type must be updated when a kind is added.
 * SAY IT "nodeTypes maps a type string to a component, and handles decide where edges attach."
 * SEE    apps/portal/src/features/learn/lessons/react-flow/demos/CustomNodesDemo.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { lazy } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

const Demo = lazy(() => import('./demos/CustomNodesDemo.tsx'));

function Explanation() {
  return (
    <>
      <p>
        A node has a <code>type</code> string. React Flow looks that string up in the <code>nodeTypes</code> object and
        renders the component it finds. The component receives <code>NodeProps</code>: the node <code>id</code>, its{' '}
        <code>data</code>, whether it is <code>selected</code> or <code>dragging</code>, and more.
      </p>
      <p>
        A <strong>handle</strong> is a connection point. <code>{'<Handle type="source" />'}</code> is where an edge
        starts, <code>{'<Handle type="target" />'}</code> is where it ends. <code>position</code> puts it on a side of
        the node. Give handles an <code>id</code> when a node has more than one of the same type.
      </p>
      <CodeBlock
        title="Typed node kinds"
        highlight={[1, 2, 3, 4, 11]}
        code={`type SourceNode = Node<{ label: string }, 'source'>;
type TransformNode = Node<{ label: string; minSpend: number }, 'transform'>;
type DestinationNode = Node<{ label: string }, 'destination'>;
type PipelineNode = SourceNode | TransformNode | DestinationNode;

function TransformNodeView({ id, data }: NodeProps<TransformNode>) {
  const { updateNodeData } = useReactFlow<PipelineNode>();
  return (
    <div>
      <Handle type="target" position={Position.Left} id="in" />
      <input className="nodrag" value={data.minSpend}
        onChange={(e) => updateNodeData(id, { minSpend: Number(e.target.value) })} />
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}

// Module level: the identity never changes.
const nodeTypes = { source: SourceNodeView, transform: memo(TransformNodeView),
  destination: DestinationNodeView } satisfies NodeTypes;`}
      />
      <ul>
        <li>
          <code>{"Node<Data, 'kind'>"}</code> ties the data shape to the type string, so a union of node kinds is a{' '}
          <em>discriminated union</em>: checking <code>node.type</code> narrows <code>node.data</code>.
        </li>
        <li>
          <code>updateNodeData</code> sends a data change through <code>onNodesChange</code>, so a controlled flow stays
          the single source of truth.
        </li>
        <li>
          <code>satisfies NodeTypes</code> checks the object without widening it, so each key keeps its exact component
          type.
        </li>
      </ul>
      <Callout tone="pitfall">
        Inputs inside nodes need the <code>nodrag</code> class (and <code>nowheel</code> for scrollable areas). Without
        it, pressing in the input starts dragging the node.
      </Callout>
      <Callout tone="pitfall">
        Defining <code>nodeTypes</code> inside a component creates a new object each render. React Flow warns, and if
        the values are new components too, every node remounts and loses its state.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-flow/custom-nodes-and-handles',
  track: 'react-flow',
  order: 2,
  title: 'Custom nodes and handles',
  summary:
    'Register node components by type, type their data with a union, and use handles to control where edges attach.',
  sayIt:
    'nodeTypes is a stable registry from type string to component; handles are the only places where edges can start or end.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lessons/react-flow/demos/CustomNodesDemo.tsx',
      note: 'Three node kinds, typed data, handles and an input with nodrag.',
    },
    {
      path: 'apps/portal/src/features/pipelines/components/PipelineCanvas.tsx',
      note: 'The real editor: nodeTypes is a module-level constant with one entry, { pipeline: PipelineNode }.',
    },
    {
      path: 'apps/portal/src/features/pipelines/components/nodes/PipelineNode.tsx',
      note: 'One custom node for every pipeline kind: the kind spec decides the handles, and each handle id is a port id.',
    },
  ],
  questions: [
    {
      q: 'How do custom nodes work in React Flow?',
      a: 'Each node has a type string. You pass a nodeTypes object that maps type strings to React components. React Flow renders the matching component inside its own node wrapper and passes NodeProps such as id, data and selected. The wrapper handles position, dragging and selection, so your component only draws the content and the handles.',
      pocket: 'nodeTypes maps type to component; the component draws content and handles.',
    },
    {
      q: 'What is a handle, and when do you give it an id?',
      a: 'A handle is a connection point on a node. A source handle starts edges and a target handle ends them, and position places it on a side. When a node has two handles of the same type, for example two outputs "matched" and "not matched", each needs an id. The edge then stores sourceHandle or targetHandle, so it attaches to the right point and your logic knows which branch it is.',
      pocket: 'Handles are connection points; ids tell several handles of one type apart.',
    },
    {
      q: 'How would you type a canvas with several node kinds?',
      a: 'Define one type per kind with Node<Data, "kind">, then a union of them. Because type is the literal kind, the union is a discriminated union: if node.type === "transform", TypeScript knows node.data has minSpend. Pass the union as the generic to ReactFlow, useReactFlow and OnNodesChange. Each component takes NodeProps of its own kind.',
      pocket: 'One Node<Data, Kind> per kind, unioned; type narrows data.',
    },
    {
      q: 'Why must nodeTypes be stable?',
      a: 'React Flow uses the components in nodeTypes as element types. If you create the object inside a component, its identity changes on every render; React Flow warns about it, and if the values are new component functions, React sees a new type and remounts every node. Remounting loses local state and focus and costs a lot with many nodes. Define it at module level or memoize it.',
      pocket: 'A new nodeTypes object each render can remount every node.',
    },
  ],
});

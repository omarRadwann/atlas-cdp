/**
 * WHAT   Lesson: a controlled React Flow canvas, where nodes and edges live in our state.
 * WHY    The Atlas pipeline editor must save, validate and undo the graph. That is only
 *        possible when the app, not the library, owns the nodes and edges.
 * TOPIC  React Flow 13: `nodes`/`edges` props, `onNodesChange` with a `NodeChangeset`,
 *        `changes.applyTo`, `addEdge`, controlled vs uncontrolled.
 * HOW    The demo (lazy-loaded) logs every changeset the canvas sends and can refuse position
 *        changes. Its JSON panel shows that our state is the single source of truth.
 * TRADE-OFF  React Flow is loaded with `lazy()`, so it stays out of the Learn chunk; the price
 *        is a short spinner the first time a React Flow demo opens.
 * SAY IT "The canvas proposes changes; my state decides which ones to apply."
 * SEE    apps/portal/src/features/learn/lessons/react-flow/demos/ControlledFlowDemo.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { lazy } from 'react';
import { Callout, CodeBlock, Compare } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

// Lazy: @xyflow/react and its CSS load only when this demo renders (its own chunk).
const Demo = lazy(() => import('./demos/ControlledFlowDemo.tsx'));

function Explanation() {
  return (
    <>
      <p>
        React Flow draws nodes and edges on a canvas you can pan and zoom. You can use it in two ways. In an{' '}
        <strong>uncontrolled</strong> flow you pass <code>defaultNodes</code> and the library keeps the state inside. In
        a <strong>controlled</strong> flow you pass <code>nodes</code> and <code>edges</code> from your own state, and
        the library tells you what the user tried to do.
      </p>
      <p>
        Every drag, select, resize or delete becomes a <em>change</em>. In React Flow 13 the changes arrive together as
        one <code>NodeChangeset</code> (or <code>EdgeChangeset</code>). You apply them with{' '}
        <code>changes.applyTo(nodes)</code> and put the result back into state. If you do not apply a change, it does
        not happen.
      </p>
      <CodeBlock
        title="The controlled loop"
        highlight={[4, 5]}
        code={`const [nodes, setNodes] = useState<MyNode[]>(initialNodes);
const [edges, setEdges] = useState<Edge[]>(initialEdges);

const onNodesChange: OnNodesChange<MyNode> = (changes) =>
  setNodes((current) => changes.applyTo(current));
const onEdgesChange: OnEdgesChange = (changes) => setEdges((current) => changes.applyTo(current));
const onConnect = (connection: Connection) => setEdges((current) => addEdge(connection, current));

<ReactFlow nodes={nodes} edges={edges}
  onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} />`}
      />
      <Compare
        beforeLabel="Uncontrolled"
        afterLabel="Controlled"
        before={
          <CodeBlock
            code={`<ReactFlow defaultNodes={nodes} defaultEdges={edges} />\n// The library owns the state.\n// Reading it means useReactFlow().getNodes().`}
          />
        }
        after={
          <CodeBlock
            code={`<ReactFlow nodes={nodes} onNodesChange={...} />\n// We own the state: save it, validate it,\n// undo it, or keep it in a Zustand store.`}
          />
        }
        note="Atlas uses controlled flows, because the pipeline graph must be saved, validated and undone."
      />
      <h3>What you gain and what you pay</h3>
      <ul>
        <li>You can filter changes (refuse a move, block a delete), save the graph, and sync it with a store.</li>
        <li>
          Every drag frame updates your state, so the component that owns the state re-renders many times per second.
        </li>
        <li>
          Keep that component small, or keep the nodes in a Zustand store and select slices (see the performance
          lesson).
        </li>
      </ul>
      <Callout tone="pitfall">
        If you pass <code>nodes</code> but forget <code>onNodesChange</code>, nothing moves: the canvas proposes the
        drag and nobody applies it. This is the most common &ldquo;my nodes are stuck&rdquo; bug.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-flow/controlled-flow',
  track: 'react-flow',
  order: 1,
  title: 'Controlled flow',
  summary: 'Keep nodes and edges in your own state; React Flow sends changesets and you decide which to apply.',
  sayIt:
    'In a controlled flow the canvas only proposes changes; my state applies them, so I can validate, save and undo every step.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lessons/react-flow/demos/ControlledFlowDemo.tsx',
      note: 'onNodesChange that logs and filters the changeset before applying it.',
    },
    {
      path: 'apps/portal/vite.config.ts',
      note: 'React Flow is put in its own "react-flow" chunk that loads only with the canvas.',
    },
  ],
  questions: [
    {
      q: 'What is the difference between a controlled and an uncontrolled React Flow?',
      a: 'In an uncontrolled flow you pass defaultNodes and defaultEdges, and React Flow keeps the state in its internal store. In a controlled flow you pass nodes and edges from your own state and handle onNodesChange and onEdgesChange. The controlled version lets you read, save, validate and undo the graph easily. The uncontrolled one is less code and renders less, but the state is harder to reach. For an editor that saves its work, controlled is the normal choice.',
      pocket: 'Uncontrolled: the library owns the graph. Controlled: I own it and apply changes.',
    },
    {
      q: 'How do node changes reach your state in React Flow 13?',
      a: 'The canvas collects all changes of one interaction (position, select, dimensions, remove, data) into a NodeChangeset. onNodesChange receives it, and you call changes.applyTo(currentNodes) inside a state updater to get the next array. Because it is an object, you can inspect it first with toArray or getByType, or build a new changeset without some changes. Anything you do not apply simply does not happen.',
      pocket: 'onNodesChange gets a changeset; applyTo turns it into the next nodes array.',
    },
    {
      q: 'Your nodes do not move when you drag them. What do you check?',
      a: 'First, that onNodesChange is passed and that it really sets state with the applied changes. Second, that the nodes array is not recreated from a constant on every render, which would reset positions. Third, that nodesDraggable is not false and the node has no draggable false. Finally, check that the parent of ReactFlow has a real height, or nothing renders at all.',
      pocket: 'Controlled nodes move only if onNodesChange applies the change to state.',
    },
    {
      q: 'Why did we lazy-load React Flow in these lessons?',
      a: 'React Flow is a large library with its own CSS, and most lessons do not need it. Lesson files are loaded together with the Learn chunk, so a direct import would add React Flow to every Learn visit. With React.lazy and a dynamic import, the demo and the library load only when a React Flow lesson opens. The Vite config also puts @xyflow into a named chunk so it is cached separately.',
      pocket: 'Heavy libraries load with the route or demo that needs them, not before.',
    },
  ],
});

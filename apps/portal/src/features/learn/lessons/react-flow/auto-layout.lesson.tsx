/**
 * WHAT   Lesson: automatic layout of a directed graph with dagre, and fitting the view after it.
 * WHY    Pipelines grow messy as users add nodes; one button should make them readable.
 * TOPIC  `@dagrejs/dagre` layered layout; React Flow `fitView`, `ReactFlowProvider`,
 *        `sourcePosition`/`targetPosition`; layout as a pure function (Strategy pattern).
 * HOW    The demo lays out the same graph top-to-bottom or left-to-right, and can scramble it.
 * TRADE-OFF  dagre computes positions on the main thread. For thousands of nodes, run the
 *        layout in a Web Worker or use ELK.
 * SAY IT "Layout is a pure function from graph to positions; React Flow only renders them."
 * SEE    apps/portal/src/features/learn/lessons/react-flow/demos/AutoLayoutDemo.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { lazy } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

const Demo = lazy(() => import('./demos/AutoLayoutDemo.tsx'));

function Explanation() {
  return (
    <>
      <p>
        React Flow does not place nodes for you: every node needs a <code>position</code>. For a directed graph like a
        pipeline, a <strong>layered</strong> layout reads best: each step sits one layer after its inputs.{' '}
        <code>dagre</code> computes that.
      </p>
      <ol>
        <li>Copy nodes (with a width and height) and edges into a dagre graph.</li>
        <li>
          Call <code>layout(graph)</code> with a direction: <code>TB</code> (top to bottom) or <code>LR</code> (left to
          right).
        </li>
        <li>Read each node&apos;s point back. dagre gives the center; React Flow wants the top-left corner.</li>
        <li>Move the handles: bottom/top for TB, right/left for LR, so edges do not bend backwards.</li>
        <li>
          Call <code>fitView()</code> so the new layout is fully visible.
        </li>
      </ol>
      <CodeBlock
        title="Layout as a pure function"
        highlight={[9, 10]}
        code={`function layoutWithDagre(nodes: FlowNode[], edges: Edge[], direction: 'TB' | 'LR'): FlowNode[] {
  const graph = new Graph<GraphLabel, NodeLabel, EdgeLabel>();
  graph.setGraph({ rankdir: direction, nodesep: 30, ranksep: 60 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) graph.setNode(n.id, { width: W, height: H });
  for (const e of edges) graph.setEdge(e.source, e.target);
  layout(graph);
  return nodes.map((n) => {
    const p = graph.node(n.id);
    return { ...n, position: { x: (p.x ?? 0) - W / 2, y: (p.y ?? 0) - H / 2 } }; // center -> top-left
  });
}`}
      />
      <p>
        <code>fitView</code> comes from <code>useReactFlow()</code>, which only works inside the React Flow store. A
        toolbar that sits <em>outside</em> <code>{'<ReactFlow>'}</code> needs a <code>{'<ReactFlowProvider>'}</code>{' '}
        around both.
      </p>
      <Callout tone="tip">
        Because the layout is a pure function with one signature, you can swap dagre for ELK or a force layout without
        touching the canvas. That is the Strategy pattern (see the patterns track).
      </Callout>
      <Callout tone="pitfall">
        Use real node sizes. If the sizes you give dagre are smaller than the rendered nodes, they overlap. With
        measured sizes, wait until <code>useNodesInitialized()</code> is true before the first layout.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-flow/auto-layout',
  track: 'react-flow',
  order: 4,
  title: 'Auto layout with dagre',
  summary: 'Compute node positions with a layered layout, convert centers to corners, move handles, then fit the view.',
  sayIt:
    'Layout is a pure function from nodes and edges to positions, so I can swap dagre for another strategy without touching the canvas.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lessons/react-flow/demos/AutoLayoutDemo.tsx',
      note: 'layoutWithDagre and the ReactFlowProvider around the toolbar.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/layout/registry.ts',
      note: 'Layouts as strategies in the app: dagre, force and radial behind one signature, picked by id.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/layout/dagre.ts',
      note: 'dagre on an undirected graph: links are pointed outward from the root (BFS depth) first, and rankdir follows RTL.',
    },
  ],
  questions: [
    {
      q: 'How would you add automatic layout to a React Flow canvas?',
      a: 'Write a pure function that takes nodes and edges and returns nodes with new positions. Inside, use a layout engine such as dagre for directed graphs: give it each node’s size, run layout, and convert the center points it returns to top-left positions. Set source and target handle positions to match the direction. Then put the nodes in state and call fitView.',
      pocket: 'Pure layout function with dagre, convert centers to corners, then fitView.',
    },
    {
      q: 'Why does useReactFlow sometimes throw or return nothing useful?',
      a: 'useReactFlow reads the React Flow store from context. The <ReactFlow> component creates that store for its children only. A toolbar rendered beside the canvas is outside it, so it has no store. Wrapping both in <ReactFlowProvider> lifts the store up so both can use it.',
      pocket: 'Hooks need the store: wrap siblings in ReactFlowProvider.',
    },
    {
      q: 'When would you not use dagre?',
      a: 'dagre is built for directed, mostly acyclic graphs and gives clean layers. For undirected networks, like an identity graph of emails and devices, a force-directed layout shows clusters better. For very large graphs or ports and nested groups, ELK gives more control. And for thousands of nodes, move layout to a Web Worker so the main thread stays free.',
      pocket: 'dagre for DAG pipelines; force for networks; ELK or a worker for big graphs.',
    },
  ],
});

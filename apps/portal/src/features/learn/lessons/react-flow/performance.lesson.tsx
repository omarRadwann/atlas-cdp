/**
 * WHAT   Lesson: React Flow performance: stable nodeTypes, memoized nodes, narrow store
 *        selectors, and rendering only visible elements.
 * WHY    A canvas re-renders on every drag and pan frame; mistakes multiply by the node count.
 * TOPIC  React Flow + React internals: element type identity, `memo`, Zustand-style
 *        selectors (`useViewportStore`), `onlyRenderVisibleElements`.
 * HOW    The demo has 100 nodes with render counters and a mount counter. Four switches turn
 *        each habit on and off so the reader can see the difference.
 * TRADE-OFF  Each optimisation has a cost (comparisons, more code, culling work); apply them
 *        where counters or the Profiler show a problem.
 * SAY IT "Stable nodeTypes, memoized nodes, narrow selectors, and cull what is off screen."
 * SEE    apps/portal/src/features/learn/lessons/react-flow/demos/PerformanceDemo.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { lazy } from 'react';
import { Callout, CodeBlock, Compare } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

const Demo = lazy(() => import('./demos/PerformanceDemo.tsx'));

function Explanation() {
  return (
    <>
      <p>
        In a controlled flow, dragging one node changes the <code>nodes</code> array on every frame. That is fine, as
        long as only the moved node does real work. Four habits keep it that way.
      </p>
      <h3>1. Stable nodeTypes</h3>
      <Compare
        before={
          <CodeBlock
            code={`function Canvas() {\n  // new object AND new component every render\n  const nodeTypes = { counter: (p) => <CounterNode {...p} /> };\n  return <ReactFlow nodeTypes={nodeTypes} ... />;\n}`}
          />
        }
        after={
          <CodeBlock
            code={`const nodeTypes = { counter: memo(CounterNode) }; // module level\n\nfunction Canvas() {\n  return <ReactFlow nodeTypes={nodeTypes} ... />;\n}`}
          />
        }
        note="A new component function is a new element type. React unmounts the old node and mounts a new one, every render."
      />
      <h3>2. memo on custom nodes</h3>
      <p>
        Wrap custom node components in <code>memo</code>. When one node moves, the others get the same props and can
        skip rendering. Keep their <code>data</code> objects stable: create a new data object only for the node that
        changed.
      </p>
      <h3>3. Narrow selectors</h3>
      <CodeBlock
        title="Select the smallest slice"
        code={`// Re-renders on every pan frame (whole viewport store):
const viewport = useViewportStore();

// Re-renders only when the rounded zoom changes:
const zoom = useViewportStore((s) => Math.round(s.transform[2] * 10) / 10);

// Several values: compare shallowly
const size = useViewportStore(useShallow((s) => ({ width: s.width, height: s.height })));`}
      />
      <p>
        React Flow 13 splits its state into several small stores (viewport, nodes, edges, connection, selection, plus an
        options store for settings), each with its own hook such as <code>useViewportStore</code>. A component
        re-renders only when the value its selector returns changes, so return the smallest value you need.{' '}
        <code>useShallow</code> here is the one exported by <code>@xyflow/react</code>.
      </p>
      <h3>4. Only render what is visible</h3>
      <p>
        <code>onlyRenderVisibleElements</code> removes nodes and edges outside the viewport from the DOM. It helps with
        hundreds of nodes; for small graphs the culling work can cost more than it saves.
      </p>
      <Callout tone="tip">
        For a big pipeline, keep nodes in a Zustand store and let each custom node select its own data by id. Then the
        component that renders <code>{'<ReactFlow>'}</code> does not re-render on every change.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-flow/performance',
  track: 'react-flow',
  order: 5,
  title: 'React Flow performance',
  summary:
    'Keep nodeTypes stable, memoize custom nodes, select the smallest store slice, and cull off-screen elements.',
  sayIt:
    'On a canvas every mistake is multiplied by the node count, so I keep nodeTypes stable, memoize nodes and use narrow selectors.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lessons/react-flow/demos/PerformanceDemo.tsx',
      note: 'The four switches, with render and mount counters.',
    },
    {
      path: 'apps/portal/src/features/learn/components/RenderCounter.tsx',
      note: 'Counts commits without causing renders.',
    },
  ],
  questions: [
    {
      q: 'A React Flow canvas with 300 nodes is slow while dragging. What do you check?',
      a: 'First I profile to see which components render on each frame. Then I check that nodeTypes and edgeTypes are defined outside the component, so nodes are not remounted. I wrap custom nodes in memo and make sure only the moved node gets a new object. I check that components read store state through narrow selectors, and I try onlyRenderVisibleElements. If the parent still re-renders too much, I move nodes into a Zustand store with per-node selectors.',
      pocket: 'Profile, stable nodeTypes, memo nodes, narrow selectors, cull, then a store.',
    },
    {
      q: 'Why does a nodeTypes object created inside a component hurt?',
      a: 'React Flow uses the values of nodeTypes as component types. A new object each render makes React Flow warn and re-check its types. If the values are inline functions, each one is a new component type, so React unmounts and remounts every node. Remounting throws away local state, focus and measured sizes, and is much more work than a re-render.',
      pocket: 'New component identity means remount, not re-render.',
    },
    {
      q: 'How do store selectors reduce re-renders?',
      a: 'A selector picks a small value from the store. The hook compares the new result with the last one (with Object.is, or shallowly with useShallow) and re-renders only if it changed. Reading the whole store makes the component depend on everything, so any change re-renders it. Returning a rounded or derived value can cut re-renders even more.',
      pocket: 'Components re-render when their selected value changes, so select little.',
    },
  ],
});

/**
 * WHAT   Lesson: validating connections while the user drags, and refusing cycles.
 * WHY    A pipeline with a loop can never finish. Atlas must stop bad edges at the source.
 * TOPIC  React Flow `isValidConnection`; graph algorithms (`wouldCreateCycle`,
 *        `topologicalSort`); one pure rule shared by pointer and keyboard paths.
 * HOW    The demo validates with a pure function that returns a discriminated union
 *        `{ ok: true } | { ok: false; reason }`. A switch turns validation off to show a cycle,
 *        and the run order (topological sort) disappears.
 * TRADE-OFF  Validation in the UI is for experience only; a real back end must check again.
 * SAY IT "isValidConnection runs during the drag, so a bad edge is refused before it exists."
 * SEE    packages/domain/src/graph/graph.ts, apps/portal/src/features/learn/lessons/react-flow/demos/ConnectionValidationDemo.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { lazy } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

const Demo = lazy(() => import('./demos/ConnectionValidationDemo.tsx'));

function Explanation() {
  return (
    <>
      <p>
        <code>isValidConnection</code> is a prop of <code>ReactFlow</code> (and of each <code>Handle</code>). React Flow
        calls it while the user drags a new edge over a handle. If it returns <code>false</code>, the handle shows as
        invalid and dropping does nothing. The bad edge never reaches your state.
      </p>
      <p>
        A pipeline is a <strong>directed acyclic graph</strong> (DAG). Adding an edge <code>source → target</code> makes
        a cycle exactly when <code>source</code> can already be reached from <code>target</code>. That is a simple
        depth-first walk from <code>target</code>: <code>wouldCreateCycle</code> in <code>@atlas/domain</code>.
      </p>
      <CodeBlock
        title="One rule for every path"
        highlight={[1, 9, 14]}
        code={`type Check = { ok: true } | { ok: false; reason: string };

function validateConnection(c: { source: string; target: string }, nodes: Node[], edges: Edge[]): Check {
  if (c.source === c.target) return { ok: false, reason: 'A node cannot connect to itself.' };
  if (edges.some((e) => e.source === c.source && e.target === c.target))
    return { ok: false, reason: 'Already connected.' };
  const adjacency = buildAdjacency(nodes.map((n) => n.id), edges);
  if (wouldCreateCycle(adjacency, c.source, c.target)) return { ok: false, reason: 'Would make a cycle.' };
  return { ok: true };
}

<ReactFlow isValidConnection={(c) => validateConnection(c, nodes, edges).ok} ... />
// The keyboard "Connect" button calls the same function and shows result.reason.`}
      />
      <ul>
        <li>Keep the rule pure and outside the component: it is then easy to unit test.</li>
        <li>Use the same rule for drag-to-connect, keyboard connect, paste and import.</li>
        <li>
          After the graph changes, <code>topologicalSort</code> gives a run order, or an error listing the nodes stuck
          on a cycle.
        </li>
      </ul>
      <Callout tone="tip">
        Shape rules come first and cost nothing: a source node with no target handle can never receive an edge. Use{' '}
        <code>isValidConnection</code> for rules that depend on the whole graph.
      </Callout>
      <Callout tone="pitfall">
        <code>isValidConnection</code> receives either an <code>Edge</code> or a <code>Connection</code>. Read only{' '}
        <code>source</code>, <code>target</code> and the handle ids, which both have.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-flow/connection-validation',
  track: 'react-flow',
  order: 3,
  title: 'Connection validation',
  summary:
    'Refuse self-loops, duplicates and cycles during the drag with isValidConnection and a pure rule from the domain package.',
  sayIt:
    'I validate with one pure function used by both the drag and the keyboard path, and the cycle check is a reachability walk from the target.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/graph/graph.ts',
      note: 'wouldCreateCycle, buildAdjacency and topologicalSort (Kahn).',
    },
    {
      path: 'apps/portal/src/features/learn/lessons/react-flow/demos/ConnectionValidationDemo.tsx',
      note: 'isValidConnection and the keyboard path sharing one rule.',
    },
    {
      path: 'packages/domain/src/pipelines/validate.ts',
      note: 'The real pipeline rule: checkConnection returns Result<void, ConnectionRejection> (port types, duplicates, cycles).',
    },
    {
      path: 'apps/portal/src/features/pipelines/model/connection.ts',
      note: 'Maps a React Flow Connection to the domain rule and turns each rejection reason into a translated message.',
    },
  ],
  questions: [
    {
      q: 'How do you stop users from creating a cycle in a node editor?',
      a: 'Pass isValidConnection to ReactFlow. It is called while the user drags over a handle, and returning false refuses the edge. Inside, build an adjacency map and check if the source is reachable from the target; if yes, the new edge would close a loop. The same function should guard every other way to add edges, like keyboard connect or paste. The server should validate again, because the UI is not a security boundary.',
      pocket: 'isValidConnection plus "is source reachable from target?" refuses cycles.',
    },
    {
      q: 'What is a topological sort and why does a pipeline need one?',
      a: 'A topological sort orders the nodes of a directed graph so every edge goes from an earlier node to a later one. A pipeline runs its steps in that order, so each step has its inputs ready. Kahn’s algorithm repeatedly takes nodes with no incoming edges. If some nodes are never freed, the graph has a cycle and no valid order exists.',
      pocket: 'Topological order is the run order; it exists only without cycles.',
    },
    {
      q: 'Why return { ok: false, reason } instead of a boolean?',
      a: 'A boolean tells the canvas yes or no, but the user also needs to know why. A discriminated union carries the reason only in the failure case, and TypeScript forces you to check ok before reading it. The canvas can still use result.ok, and the keyboard path or a toast can show result.reason. It is the Result pattern in a small form.',
      pocket: 'A Result-style union gives a reason, and the compiler makes you check it.',
    },
  ],
});

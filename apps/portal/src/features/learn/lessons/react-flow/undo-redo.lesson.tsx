/**
 * WHAT   Lesson: undo and redo on a canvas with the Command pattern.
 * WHY    An editor without undo makes users afraid to try things. Atlas pipelines need it.
 * TOPIC  `createHistory` and `Command<S>` from `@atlas/domain`; which React Flow events become
 *        history steps; coalescing; keyboard shortcuts scoped to the editor.
 * HOW    The demo turns user intents (add, connect, move on drag stop, delete) into commands.
 *        Drag frames and selection are applied directly and are not history.
 * TRADE-OFF  Commands are small but each kind needs apply and revert code; snapshots are
 *        simpler but use more memory per step.
 * SAY IT "Record intents, not frames: one drag is one command from start to end."
 * SEE    packages/domain/src/history/history.ts, apps/portal/src/features/learn/lessons/react-flow/demos/UndoRedoDemo.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { lazy } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

const Demo = lazy(() => import('./demos/UndoRedoDemo.tsx'));

function Explanation() {
  return (
    <>
      <p>
        The Command pattern stores each change as an object with <code>apply(state)</code> and{' '}
        <code>revert(state)</code>. The history keeps two stacks: <em>past</em> and <em>future</em>. Undo pops from
        past, reverts, and pushes to future. Redo does the opposite. A new command clears the future.
      </p>
      <h3>What becomes a step?</h3>
      <ul>
        <li>
          <strong>Yes:</strong> add node, delete, connect, and a move <em>recorded once on drag stop</em> from the start
          position to the end position.
        </li>
        <li>
          <strong>No:</strong> selection and the 60 position changes per second during a drag. They are applied
          directly.
        </li>
      </ul>
      <CodeBlock
        title="A move command"
        highlight={[6, 7]}
        code={`const moveCommand = (moves: Map<string, { from: XYPosition; to: XYPosition }>): Command<FlowState> => ({
  label: 'Move node',
  apply: (s) => setPositions(s, moves, 'to'),
  revert: (s) => setPositions(s, moves, 'from'),
});
onNodeDragStart = (_e, _n, nodes) => (start.current = new Map(nodes.map((n) => [n.id, n.position])));
onNodeDragStop = (_e, _n, nodes) => setState(history.execute(state, moveCommand(diff(start.current, nodes))));`}
      />
      <p>
        <strong>Coalescing</strong>: commands with the same <code>coalesceKey</code> that arrive within a short window
        merge into one step. Pressing an arrow key ten times should undo as one move.
      </p>
      <p>
        <strong>Delete</strong> needs care: React Flow sends remove changes and also calls <code>onDelete</code>. We
        drop the raw remove changes and execute one remove command that also captures the connected edges, so undo
        restores them too.
      </p>
      <Callout tone="pitfall">
        Do not call <code>history.execute</code> inside a <code>setState</code> updater. Updaters must be pure; Strict
        Mode calls them twice in development, which pushes every command twice.
      </Callout>
      <Callout tone="tip">
        Listen for Ctrl+Z on the editor element, not on <code>window</code>. Otherwise undo in a text field elsewhere on
        the page would undo the canvas.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-flow/undo-redo',
  track: 'react-flow',
  order: 6,
  title: 'Undo and redo on a canvas',
  summary: 'Turn user intents into commands with apply and revert; record a drag once on stop; merge fast repeats.',
  sayIt:
    'Each user intent is a command that can apply and revert itself, so undo is walking a stack; drag frames are not history, only the final move is.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/history/history.ts',
      note: 'createHistory: past and future stacks, coalescing, max depth.',
    },
    {
      path: 'packages/domain/src/history/history.test.ts',
      note: 'Unit tests for undo, redo and coalescing with an injected clock.',
    },
    {
      path: 'apps/portal/src/features/learn/lessons/react-flow/demos/UndoRedoDemo.tsx',
      note: 'Which React Flow events become commands.',
    },
    {
      path: 'apps/portal/src/features/pipelines/store.ts',
      note: 'The real pipeline editor store: the same history, with breakCoalescing after a drag.',
    },
  ],
  questions: [
    {
      q: 'How would you implement undo/redo in a node editor?',
      a: 'I use the Command pattern: every user intent is an object with apply and revert. A history object keeps a past stack and a future stack; execute applies and pushes to past and clears future, undo reverts the top of past and moves it to future, redo does the opposite. I record only intents, so a drag becomes one move from start to end on drag stop. I cap the depth so memory stays bounded.',
      pocket: 'Commands with apply/revert on two stacks; one command per intent.',
    },
    {
      q: 'Commands or snapshots: which would you choose?',
      a: 'Snapshots store the whole state per step: very simple and always correct, but memory grows with graph size times steps. Commands store only the change and how to reverse it: small, and they can carry labels for an undo menu, but each kind needs correct revert code. With immutable data, snapshots share structure and can be cheap enough. For a big canvas I prefer commands; for a small form, snapshots.',
      pocket: 'Snapshots are simple and heavy; commands are small and need revert logic.',
    },
    {
      q: 'What is coalescing and why do you need it?',
      a: 'Coalescing merges several quick commands of the same kind into one undo step. Without it, ten arrow-key nudges or a typed label would need ten undos. The history merges a new command with the last one when they share a coalesce key and arrive within a time window. A pointer-up or an undo breaks coalescing so the next action starts a new step.',
      pocket: 'Merge quick, same-kind commands so one gesture is one undo.',
    },
    {
      q: 'Why must history calls stay out of setState updater functions?',
      a: 'Updater functions must be pure because React may call them more than once. In Strict Mode during development React calls them twice on purpose to find impure code. history.execute mutates the history stacks, so inside an updater each command would be pushed twice. Call the history in the event handler and pass the result to setState.',
      pocket: 'Updaters can run twice; keep side effects like history pushes out of them.',
    },
  ],
});

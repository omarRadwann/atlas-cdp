/**
 * WHAT   Lesson: what a fiber is, how React walks the fiber tree one unit at a time, and how
 *        the scheduler can pause between units (time slicing, lanes).
 * WHY    "Fiber" is the word behind every concurrent feature. Being able to draw the work loop
 *        is what separates a senior answer from a buzzword.
 * TOPIC  React internals: fiber nodes (child / sibling / return), beginWork and completeWork,
 *        the work loop, shouldYield, lanes (priorities), double buffering (current vs work-in-progress).
 * HOW    The demo is a model of the real loop over a small tree. "Step" runs one unit of work.
 *        The time-slice control marks where a concurrent render would give the main thread back
 *        to the browser. The pointers (child, sibling, return) are shown for the current fiber.
 * TRADE-OFF  A model, not React's source: names match React (performUnitOfWork, beginWork,
 *        completeWork) but details such as effect lists and lanes on each fiber are left out.
 * SAY IT "A fiber is a unit of work with child, sibling and return pointers, so React can stop after any unit and continue later."
 * SEE    learn/react-internals/use-transition, learn/react-internals/render-vs-commit
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, Label, cn } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

// ---------------------------------------------------------------------------------------------
// The model: a tiny fiber tree and the real shape of React's work loop.
// ---------------------------------------------------------------------------------------------
interface FiberModel {
  readonly name: string;
  readonly type: 'host-root' | 'component' | 'host';
  child?: FiberModel;
  sibling?: FiberModel;
  return?: FiberModel;
}

/** Builds fibers from a nested description and links child / sibling / return pointers. */
function buildTree(
  node: { name: string; type: FiberModel['type']; children?: Parameters<typeof buildTree>[0][] },
  parent?: FiberModel,
): FiberModel {
  const fiber: FiberModel = { name: node.name, type: node.type, ...(parent ? { return: parent } : {}) };
  let previous: FiberModel | undefined;
  for (const childNode of node.children ?? []) {
    const child = buildTree(childNode, fiber);
    if (previous) previous.sibling = child;
    else fiber.child = child;
    previous = child;
  }
  return fiber;
}

const ROOT = buildTree({
  name: 'HostRoot',
  type: 'host-root',
  children: [
    {
      name: 'App',
      type: 'component',
      children: [
        { name: 'Header', type: 'component', children: [{ name: 'h1', type: 'host' }] },
        {
          name: 'CustomerList',
          type: 'component',
          children: [
            { name: 'Row (Amal)', type: 'component', children: [{ name: 'li', type: 'host' }] },
            { name: 'Row (Faris)', type: 'component', children: [{ name: 'li', type: 'host' }] },
          ],
        },
      ],
    },
  ],
});

interface Step {
  readonly fiber: FiberModel;
  readonly phase: 'begin' | 'complete';
}

/** Runs the same traversal as React's workLoop / performUnitOfWork / completeUnitOfWork. */
function plan(root: FiberModel): Step[] {
  const steps: Step[] = [];
  let next: FiberModel | undefined = root;
  while (next) {
    // performUnitOfWork: beginWork, then go down to the child if there is one.
    steps.push({ fiber: next, phase: 'begin' });
    if (next.child) {
      next = next.child;
      continue;
    }
    // completeUnitOfWork: complete this fiber; then the sibling, or climb up and complete the parent.
    let completed: FiberModel | undefined = next;
    next = undefined;
    while (completed) {
      steps.push({ fiber: completed, phase: 'complete' });
      if (completed.sibling) {
        next = completed.sibling;
        break;
      }
      completed = completed.return;
    }
  }
  return steps;
}

const STEPS = plan(ROOT);

/** Flattens the tree for display, with depth. */
function flatten(fiber: FiberModel, depth = 0): { fiber: FiberModel; depth: number }[] {
  const rows = [{ fiber, depth }];
  for (let child = fiber.child; child; child = child.sibling) rows.push(...flatten(child, depth + 1));
  return rows;
}
const ROWS = flatten(ROOT);

function Demo() {
  const [position, setPosition] = useState(0); // number of steps already done
  const [slice, setSlice] = useState(4); // units of work per time slice
  const sliceId = useId();
  const current = STEPS[Math.min(position, STEPS.length) - 1];
  const finished = position >= STEPS.length;
  const begun = new Set(
    STEPS.slice(0, position)
      .filter((s) => s.phase === 'begin')
      .map((s) => s.fiber),
  );
  const completed = new Set(
    STEPS.slice(0, position)
      .filter((s) => s.phase === 'complete')
      .map((s) => s.fiber),
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Button onClick={() => setPosition((p) => Math.min(p + 1, STEPS.length))} disabled={finished}>
          Step (one unit of work)
        </Button>
        <Button
          variant="outline"
          onClick={() => setPosition((p) => Math.min(p + slice, STEPS.length))}
          disabled={finished}
        >
          Run one time slice
        </Button>
        <Button variant="ghost" onClick={() => setPosition(0)}>
          Reset
        </Button>
        <div className="grid gap-1">
          <Label htmlFor={sliceId}>Units per time slice: {slice}</Label>
          <input
            id={sliceId}
            type="range"
            min={1}
            max={8}
            value={slice}
            onChange={(e) => setSlice(Number(e.target.value))}
            className="w-40 accent-(--color-primary)"
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-label="Fiber tree" className="grid gap-1">
          <h3 className="text-sm font-semibold">Fiber tree (work-in-progress)</h3>
          <ul className="grid gap-0.5 font-mono text-sm">
            {ROWS.map(({ fiber, depth }) => (
              <li
                key={fiber.name}
                style={{ paddingInlineStart: `${depth * 1.25}rem` }}
                className={cn(
                  'rounded-sm px-1',
                  current?.fiber === fiber && 'bg-primary-soft font-semibold text-primary-soft-foreground',
                )}
              >
                {fiber.name}{' '}
                {completed.has(fiber) ? (
                  <Badge tone="success">completed</Badge>
                ) : begun.has(fiber) ? (
                  <Badge tone="warning">begun</Badge>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Current unit of work" className="grid content-start gap-2 text-sm" aria-live="polite">
          <h3 className="font-semibold">Current unit of work</h3>
          {current ? (
            <>
              <p>
                <code>{current.phase === 'begin' ? 'beginWork' : 'completeWork'}</code>(
                <strong>{current.fiber.name}</strong>)
              </p>
              <p className="text-muted-foreground">
                {current.phase === 'begin'
                  ? current.fiber.type === 'component'
                    ? 'Calls the component function and reconciles the children it returns.'
                    : 'Reconciles the children of this node.'
                  : current.fiber.type === 'host'
                    ? 'Creates or updates the DOM node in memory (not yet on screen) and collects effects.'
                    : 'Bubbles up flags so commit knows which subtrees have work.'}
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 font-mono">
                <dt>child</dt>
                <dd>{current.fiber.child?.name ?? 'null'}</dd>
                <dt>sibling</dt>
                <dd>{current.fiber.sibling?.name ?? 'null'}</dd>
                <dt>return</dt>
                <dd>{current.fiber.return?.name ?? 'null'}</dd>
              </dl>
            </>
          ) : (
            <p className="text-muted-foreground">Press Step to begin the render phase at the root.</p>
          )}
          <p>
            Progress: {position} / {STEPS.length} units.{' '}
            {finished ? (
              <strong>Render phase done: React now commits the whole tree in one synchronous step.</strong>
            ) : position > 0 && position % slice === 0 ? (
              <strong>
                shouldYield() is true: React gives the main thread back to the browser here and continues later.
              </strong>
            ) : null}
          </p>
        </section>
      </div>
      <Callout tone="tip">
        Watch the order: React goes <em>down</em> through children with beginWork, and comes back <em>up</em> with
        completeWork, moving to a sibling when it can. Because the next unit is just a pointer, React can stop after any
        step and resume later. A recursive function call stack could not do that.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        Before React 16, rendering was a recursive walk. Once it started, it could not stop until the whole tree was
        done. A big update froze typing and animations. <strong>Fiber</strong> is the rewrite that fixed this.
      </p>
      <h3>A fiber is an object and a unit of work</h3>
      <p>
        Every component instance and DOM element in your tree has a fiber. A fiber stores its type, props, state (the
        hook list), effects, and three pointers: <code>child</code> (first child), <code>sibling</code> (next child of
        the same parent) and <code>return</code> (the parent). This turns the tree into a linked list that a simple loop
        can walk.
      </p>
      <CodeBlock
        title="The work loop (simplified from React)"
        highlight={[2, 3]}
        code={`function workLoopConcurrent() {
  while (workInProgress !== null && !shouldYield()) {
    workInProgress = performUnitOfWork(workInProgress); // beginWork; returns child or null
  }
}
// performUnitOfWork(fiber): beginWork(fiber); if no child -> completeUnitOfWork(fiber)
// completeUnitOfWork: completeWork; go to sibling, else climb with .return`}
      />
      <h3>Scheduling: lanes and yielding</h3>
      <ul>
        <li>
          Each update gets a <strong>lane</strong> (a priority bit). A click is a sync/discrete lane; a{' '}
          <code>startTransition</code> update is a transition lane; data that arrives later can be lower still.
        </li>
        <li>
          For a sync lane React uses <code>workLoopSync</code> (no yielding). For transitions it uses the concurrent
          loop, which checks <code>shouldYield()</code> about every 5 ms and gives the browser time to paint and handle
          input.
        </li>
        <li>
          If an urgent update arrives while a transition is rendering, React throws the unfinished work away and starts
          the urgent one. That is safe because the render phase has no side effects.
        </li>
      </ul>
      <h3>Double buffering</h3>
      <p>
        React keeps two trees: <code>current</code> (on screen) and <code>workInProgress</code> (being built). Fibers
        point to each other with <code>alternate</code>. Commit applies the DOM changes and then swaps the root pointer,
        so the work-in-progress tree becomes the new current tree and the screen always shows a complete tree.
      </p>
      <Callout tone="pitfall">
        Fiber does not make one slow component fast. It only lets React pause <em>between</em> components. A single
        component that blocks for 200 ms still blocks for 200 ms.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/fiber-and-scheduling',
  track: 'react-internals',
  order: 2,
  title: 'Fiber and scheduling',
  summary:
    'Fibers turn the component tree into a linked list of units of work, so React can pause, prioritise and resume rendering.',
  sayIt:
    'A fiber is a unit of work with child, sibling and return pointers; the work loop processes one fiber at a time and can yield to the browser between them, which is what makes concurrent rendering possible.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/pages/LearnHomePage.tsx',
      note: 'useDeferredValue gives the lesson list a lower lane than the search input.',
    },
    { path: 'apps/portal/src/main.tsx', note: 'createRoot enables concurrent features for the whole app.' },
  ],
  questions: [
    {
      q: 'What is a fiber in React?',
      a: 'A fiber is a plain JavaScript object that represents one component instance or host element and the work to do for it. It stores the type, props, the hook list, flags for effects, and pointers to its child, its next sibling and its parent (return). Because of these pointers, React can walk the tree with a loop instead of recursion. That lets React stop after any fiber and continue later, or throw the work away.',
      pocket: 'A fiber is a unit of work in a linked tree, so rendering can be paused and resumed.',
    },
    {
      q: 'Walk me through the render phase work loop.',
      a: 'React starts at the root and calls performUnitOfWork on one fiber at a time. beginWork renders the component (calls the function and reconciles its children) and returns the first child. When a fiber has no child, completeUnitOfWork runs completeWork on it, which prepares DOM nodes in memory, and moves to the sibling or climbs up to the parent. In concurrent mode the loop checks shouldYield between units and gives the main thread back if the time slice (about 5 ms) is used.',
      pocket: 'Down with beginWork, up with completeWork, yield between units.',
    },
    {
      q: 'What are lanes?',
      a: "Lanes are React's priority system, stored as bits. Every update is given a lane based on where it came from: a discrete event like a click gets a high-priority lane, a startTransition update gets a transition lane. React renders the highest priority lanes first and can interrupt a lower-priority render to handle an urgent one. Bits make it cheap to group, merge and check pending priorities.",
      pocket: 'Lanes are priority bits that decide what React renders first.',
    },
    {
      q: 'What does double buffering mean in React?',
      a: 'React keeps the current tree, which matches the screen, and a work-in-progress tree that it builds during render. Each fiber links to its twin through the alternate field, so React can reuse objects. When the render is complete, the commit phase applies DOM changes and the root pointer switches to the new tree. The user never sees a half-built tree.',
      pocket: 'Build the next tree off-screen, then swap it in at commit.',
    },
  ],
});

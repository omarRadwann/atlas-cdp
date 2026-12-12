/**
 * WHAT   Lesson: the render phase and the commit phase, and why "re-render" does not mean "DOM change".
 * WHY    Most React performance talk is confused because people mix the two phases.
 * TOPIC  React internals: render vs commit; layout effects vs passive effects; purity.
 * HOW    The demo counts three different things per component: render calls (counted during
 *        render, on purpose impure), commits (counted in a layout effect) and real DOM mutations
 *        (counted by a MutationObserver). Clicking buttons shows they are not the same number.
 * TRADE-OFF  Counting during render breaks the purity rule. We do it only here, to make the
 *        render phase visible; in Strict Mode (dev) the render count doubles, which is the lesson.
 * SAY IT "Render computes what the UI should be; commit applies the difference to the DOM."
 * SEE    apps/portal/src/features/learn/components/RenderCounter.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Button } from '@atlas/ui';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

// ---------------------------------------------------------------------------------------------
// A tiny external store for the demo's numbers. Render-phase writes go into `pending` WITHOUT
// notifying (notifying during render would update another component mid-render). The parent
// publishes after commit, in a passive effect.
// ---------------------------------------------------------------------------------------------
type Row = { renders: number; commits: number; mutations: number };
type Stats = Readonly<Record<'Parent' | 'ShowsCount' | 'StaticText', Row>>;
const emptyRow = (): Row => ({ renders: 0, commits: 0, mutations: 0 });
const pending: Record<keyof Stats, Row> = { Parent: emptyRow(), ShowsCount: emptyRow(), StaticText: emptyRow() };
let snapshot: Stats = structuredClone(pending);
const listeners = new Set<() => void>();
const statsStore = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => snapshot,
  publish: () => {
    snapshot = structuredClone(pending);
    for (const listener of listeners) listener();
  },
  reset: () => {
    for (const key of Object.keys(pending) as (keyof Stats)[]) pending[key] = emptyRow();
    statsStore.publish();
  },
};

/** Counts render calls (impure on purpose), commits and DOM mutations of one component. */
function useMeasure(name: keyof Stats) {
  // eslint-disable-next-line react-hooks/immutability -- deliberate impure write: this demo exists to make the render phase visible.
  pending[name].renders += 1;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    pending[name].commits += 1;
  });
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    // A MutationObserver sees what the commit phase really changed in the DOM.
    const observer = new MutationObserver((records) => {
      pending[name].mutations += records.length;
      statsStore.publish();
    });
    observer.observe(node, { subtree: true, childList: true, characterData: true, attributes: true });
    return () => observer.disconnect();
  }, [name]);
  return box;
}

function ShowsCount({ count }: { count: number }) {
  const box = useMeasure('ShowsCount');
  return (
    <div ref={box} className="rounded-md border p-2 text-sm">
      ShowsCount: <strong>{count}</strong>
    </div>
  );
}

function StaticText() {
  const box = useMeasure('StaticText');
  return (
    <div ref={box} className="rounded-md border p-2 text-sm">
      StaticText: I never change.
    </div>
  );
}

function Parent() {
  const [count, setCount] = useState(0);
  const box = useMeasure('Parent');
  // Publish after every commit so the table shows the latest numbers.
  useEffect(() => statsStore.publish());
  return (
    <div ref={box} className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setCount((c) => c + 1)}>setCount(count + 1)</Button>
        <Button variant="outline" onClick={() => setCount((c) => c)}>
          setCount(same value)
        </Button>
      </div>
      <ShowsCount count={count} />
      <StaticText />
    </div>
  );
}

/**
 * The numbers table. It is a SIBLING of Parent, not its parent.
 * PITFALL: if the component that subscribes to the stats also rendered <Parent />, every publish
 * would re-render Parent, which publishes again: an endless loop.
 */
function StatsTable() {
  const stats = useSyncExternalStore(statsStore.subscribe, statsStore.getSnapshot, statsStore.getSnapshot);
  return (
    <table className="w-full text-sm">
      <caption className="text-start text-sm font-medium">What happened, per component</caption>
      <thead>
        <tr className="border-b text-start">
          <th scope="col" className="py-1 text-start">
            Component
          </th>
          <th scope="col" className="text-end">
            Render calls
          </th>
          <th scope="col" className="text-end">
            Commits
          </th>
          <th scope="col" className="text-end">
            DOM mutations
          </th>
        </tr>
      </thead>
      <tbody>
        {(Object.keys(stats) as (keyof Stats)[]).map((name) => (
          <tr key={name} className="border-b">
            <th scope="row" className="py-1 text-start font-mono font-normal">
              {name}
            </th>
            <td className="text-end tabular-nums">{stats[name].renders}</td>
            <td className="text-end tabular-nums">{stats[name].commits}</td>
            <td className="text-end tabular-nums">{stats[name].mutations}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Demo() {
  const [run, setRun] = useState(0);
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Click the buttons. Compare the three columns. In development (Strict Mode) every render call is made twice.
      </p>
      <Parent key={run} />
      <StatsTable />
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            statsStore.reset();
            setRun((r) => r + 1);
          }}
        >
          Reset (remount)
        </Button>
      </div>
      <Callout tone="tip">
        Expected: each +1 click renders all three components, but only <code>ShowsCount</code> gets a DOM mutation.
        <code>StaticText</code> re-rendered for nothing, and React still did not touch its DOM. The &ldquo;same
        value&rdquo; button usually renders nothing at all: React bails out because <code>Object.is(old, new)</code> is
        true.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        React updates the screen in two phases. In the <strong>render phase</strong> React calls your components. Each
        component returns elements, which are plain objects that describe the UI. React compares them with the last
        result (this is <em>reconciliation</em>) and makes a list of changes. Nothing on the screen changes yet.
      </p>
      <p>
        In the <strong>commit phase</strong> React applies that list to the DOM in one go. Then it runs layout effects (
        <code>useLayoutEffect</code>, before the browser paints). Passive effects (<code>useEffect</code>) run later,
        usually after the browser has painted. One exception: when the update came from a discrete event such as a
        click, React 18 and later flush the passive effects before paint, so their result shows on the same frame.
      </p>
      <h3>Why the split matters</h3>
      <ul>
        <li>
          Render must be <strong>pure</strong>: same props and state, same output, no side effects. React may call it
          twice (Strict Mode), pause it, or throw it away (concurrent rendering). Only commit is final.
        </li>
        <li>
          Commit is <strong>synchronous</strong> and cannot be interrupted, so the user never sees half an update.
        </li>
        <li>
          A &ldquo;re-render&rdquo; is a render-phase cost (calling functions, diffing). It changes the DOM only where
          the output differs. Many re-renders are cheap; slow ones are worth fixing after you measure.
        </li>
      </ul>
      <CodeBlock
        title="Order of work for one update"
        highlight={[2, 5]}
        code={`setState(next)            // 1. schedule an update
// render phase (pure, can be interrupted)
Parent() -> ShowsCount() -> StaticText()   // 2. call components, diff the results
// commit phase (sync, cannot be interrupted)
apply DOM changes          // 3. only the nodes that differ
useLayoutEffect callbacks  // 4. before paint: measure layout here
browser paints
useEffect callbacks        // 5. usually after paint: subscriptions, fetches, logging`}
      />
      <Callout tone="pitfall">
        Side effects in the render body (writing to a ref, a global, or calling an API) can run more than once or for a
        render that never commits. Put them in an event handler or an effect.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/render-vs-commit',
  track: 'react-internals',
  order: 1,
  title: 'Render vs commit',
  summary:
    'React first calls your components and diffs the result (render), then applies only the differences to the DOM (commit).',
  sayIt:
    'Render is a pure calculation that React can repeat or throw away; commit is the short, synchronous step that touches the DOM and runs effects.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/components/RenderCounter.tsx',
      note: 'Counts commits with a layout effect, so measuring never causes a render.',
    },
    {
      path: 'apps/portal/src/main.tsx',
      note: 'The app renders inside StrictMode, which double-calls render in development.',
    },
  ],
  questions: [
    {
      q: 'What is the difference between the render phase and the commit phase?',
      a: 'In the render phase React calls components and builds a new tree of elements, then compares it with the previous tree to find changes. This work is pure and, with concurrent rendering, can be paused, restarted or thrown away. In the commit phase React applies the changes to the DOM, attaches refs and runs layout effects, then later passive effects. Commit is synchronous so the user never sees a half-applied update.',
      pocket: 'Render calculates, commit applies; only commit touches the DOM.',
    },
    {
      q: 'If a component re-renders, does the DOM change?',
      a: 'Not necessarily. A re-render means React called the function again and compared the output. If the output is the same, the commit phase has nothing to apply for that component and the DOM is untouched. So a re-render costs JavaScript time, not DOM work. That is why you measure before adding memo everywhere.',
      pocket: 'Re-render is CPU work; DOM work happens only for real differences.',
    },
    {
      q: 'Why must render be pure, and how does Strict Mode help?',
      a: 'React may call a render more than once, or start a render and discard it when a more urgent update comes in. Side effects in render would then run too often or for UI that never appears. In development Strict Mode calls components twice and mounts effects twice to expose such impure code early. It has no effect in production.',
      pocket: 'Render may run many times or never commit, so it must not have side effects.',
    },
    {
      q: 'When do you use useLayoutEffect instead of useEffect?',
      a: 'useLayoutEffect runs after DOM changes but before the browser paints, so it can measure layout (sizes, positions) and adjust it without a visible flicker. useEffect usually runs after paint and does not block it, so it is the default for subscriptions, fetching and logging. Layout effects block painting, so keep them short. Also, layout effects do not run during server rendering.',
      pocket: 'Layout effect: measure before paint. Effect: everything else, after paint.',
    },
  ],
});

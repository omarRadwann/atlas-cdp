/**
 * WHAT   Lesson: `useSyncExternalStore`: the safe way to read a store that lives outside React
 *        (Redux, Zustand, a WebSocket client, localStorage, browser APIs), and the "tearing"
 *        bug it prevents in concurrent rendering.
 * WHY    Concurrent rendering pauses between components. If a store changes during the pause,
 *        half the screen can show the old value and half the new one. That is tearing.
 * TOPIC  React internals: external stores, subscribe/getSnapshot, snapshot caching, tearing,
 *        forced synchronous re-render.
 * HOW    An external counter ticks every few milliseconds while a transition renders 40 slow
 *        cells. In "naive" mode each cell reads the store directly; in the other mode each cell
 *        uses useSyncExternalStore. After the commit the demo counts how many DIFFERENT values
 *        the cells show. More than one value means the UI tore.
 * TRADE-OFF  useSyncExternalStore protects consistency by re-rendering synchronously when it
 *        detects a change mid-render, so a fast-changing store loses the benefit of time slicing.
 * SAY IT "useSyncExternalStore subscribes to an outside store and guarantees every component sees the same snapshot in one render, which prevents tearing."
 * SEE    apps/portal/src/features/learn/lib/progress.ts, apps/portal/src/features/learn/hooks/useProgress.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button } from '@atlas/ui';
import { memo, useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { Callout, CodeBlock, Compare, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { slowDown } from './kit.tsx';

// ---------------------------------------------------------------------------------------------
// The external store: a number that React does not own.
// ---------------------------------------------------------------------------------------------
let value = 0;
let timer: number | undefined;
const listeners = new Set<() => void>();
const ticker = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => value,
  start: () => {
    if (timer !== undefined) return;
    timer = window.setInterval(() => {
      value += 1;
      for (const listener of listeners) listener();
    }, 1);
  },
  stop: () => {
    window.clearInterval(timer);
    timer = undefined;
  },
};

const CELLS = Array.from({ length: 40 }, (_, i) => i);

const NaiveCell = memo(function NaiveCell({ version }: { version: number }) {
  slowDown(4); // slow enough that React yields between cells in a transition
  // PITFALL: reading mutable outside data during render. Nothing tells React it changed mid-render.
  const current = ticker.getSnapshot();
  return (
    <li className="rounded-sm border px-1 text-center font-mono text-xs" data-version={version}>
      {current}
    </li>
  );
});

const SafeCell = memo(function SafeCell({ version }: { version: number }) {
  slowDown(4);
  const current = useSyncExternalStore(ticker.subscribe, ticker.getSnapshot, ticker.getSnapshot);
  return (
    <li className="rounded-sm border px-1 text-center font-mono text-xs" data-version={version}>
      {current}
    </li>
  );
});

function Demo() {
  const [safe, setSafe] = useState(false);
  const [version, setVersion] = useState(0);
  const [isPending, startTransition] = useTransition();
  const grid = useRef<HTMLUListElement>(null);
  const result = useRef<HTMLSpanElement>(null);

  // After each commit: stop the ticker and count distinct values on screen (written to the DOM,
  // so measuring does not cause another render).
  useEffect(() => {
    ticker.stop();
    const texts = new Set(Array.from(grid.current?.children ?? [], (cell) => cell.textContent));
    if (result.current && version > 0) {
      result.current.textContent =
        texts.size > 1
          ? `TORN: the cells show ${texts.size} different values in one commit.`
          : 'Consistent: every cell shows the same value.';
    }
  }, [version, safe]);

  useEffect(() => () => ticker.stop(), []);

  function run() {
    ticker.start();
    startTransition(() => setVersion((v) => v + 1));
  }

  const Cell = safe ? SafeCell : NaiveCell;
  return (
    <div className="grid gap-4">
      <LabeledSwitch
        label="Cells use useSyncExternalStore"
        checked={safe}
        onCheckedChange={setSafe}
        hint="Off: each cell reads ticker.getSnapshot() directly."
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={run} disabled={isPending}>
          Render 40 slow cells in a transition
        </Button>
        {isPending ? <Badge tone="warning">rendering… the store keeps ticking</Badge> : null}
      </div>
      <p className="font-medium" role="status">
        <span ref={result}>Press the button. Try it a few times in each mode.</span>
      </p>
      <ul ref={grid} className="grid grid-cols-8 gap-1 sm:grid-cols-10" aria-label="Cells">
        {CELLS.map((i) => (
          <Cell key={i} version={version} />
        ))}
      </ul>
      <Callout tone="info">
        Tearing needs a real browser with time slicing; the numbers depend on your machine. In the safe mode React
        notices that the snapshot changed during the render and re-renders all cells synchronously, so they always
        agree.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        React state lives in fibers and changes only through React. An <strong>external store</strong> changes on its
        own schedule: a socket message, a timer, another tab. Components must subscribe to it and read a consistent
        value.
      </p>
      <Compare
        beforeLabel="Old way (can tear)"
        afterLabel="useSyncExternalStore"
        before={
          <CodeBlock
            code={`const [v, setV] = useState(store.get());
useEffect(() => store.subscribe(() => setV(store.get())), []);
// gap: changes between render and subscribe are missed`}
          />
        }
        after={
          <CodeBlock
            code={`const v = useSyncExternalStore(\n  store.subscribe,   // (listener) => unsubscribe\n  store.getSnapshot, // () => current value\n);`}
          />
        }
      />
      <h3>What React does with it</h3>
      <ul>
        <li>Subscribes during commit and re-renders the component when the listener fires.</li>
        <li>
          During a concurrent render it remembers the snapshot each component read. Before commit it checks again; if
          the store changed, it throws the work away and re-renders <strong>synchronously</strong>, so the screen never
          mixes two versions.
        </li>
        <li>
          The third argument, <code>getServerSnapshot</code>, gives the value for server rendering and hydration.
        </li>
      </ul>
      <h3>Rules for getSnapshot</h3>
      <ul>
        <li>
          It must return the same value (by <code>Object.is</code>) while the store has not changed. Returning a new
          object each call causes an infinite loop.
        </li>
        <li>
          Keep <code>subscribe</code> stable (module level or <code>useCallback</code>), or React resubscribes on every
          render.
        </li>
        <li>Select small pieces: a component re-renders whenever its snapshot changes.</li>
      </ul>
      <p>
        Redux (<code>useSelector</code>) and Zustand use this hook inside. Atlas uses it directly for lesson progress in
        localStorage.
      </p>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/use-sync-external-store',
  track: 'react-internals',
  order: 10,
  title: 'useSyncExternalStore and tearing',
  summary:
    'Subscribe to a store outside React with a stable subscribe and a cached snapshot, and avoid tearing in concurrent renders.',
  sayIt:
    'useSyncExternalStore subscribes a component to an outside store and makes React check the snapshot before commit, so one render never shows two versions of the data; getSnapshot must return a cached value.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lib/progress.ts',
      note: 'A localStorage store with subscribe, a cached getSnapshot and cross-tab updates.',
    },
    {
      path: 'apps/portal/src/features/learn/hooks/useProgress.ts',
      note: 'The hook that reads it with useSyncExternalStore.',
    },
  ],
  questions: [
    {
      q: 'What is tearing and why can it happen in concurrent React?',
      a: 'Tearing is when one rendered screen shows inconsistent data, for example half the components show the old value of a store and half the new one. In concurrent rendering React pauses between components and lets the browser run other code. If an external store changes during that pause, components rendered later read the new value while earlier ones already used the old one. React state cannot tear because React controls its updates, but outside stores can.',
      pocket: 'Tearing is one screen showing two versions of outside data.',
    },
    {
      q: 'How does useSyncExternalStore prevent tearing?',
      a: 'It records the snapshot each component read during a render. Before committing, React reads the snapshots again. If any changed, it discards the concurrent work and re-renders synchronously, which cannot be interrupted, so every component gets the same value. It also handles subscribing and unsubscribing at the right time, so no change between render and subscription is missed.',
      pocket: 'It re-checks snapshots before commit and re-renders synchronously on a change.',
    },
    {
      q: 'What are common mistakes with useSyncExternalStore?',
      a: 'The most common one is a getSnapshot that returns a new object or array on each call, which React sees as a change every time and loops. The fix is to return a cached value, or select a primitive. Another is passing an inline subscribe function, which resubscribes on every render. A third is selecting a big object, so every small store change re-renders the component.',
      pocket: 'Cache the snapshot, keep subscribe stable, select small values.',
    },
  ],
});

/**
 * WHAT   Lesson: profiling React. Measure a slow render with `<Profiler>`, find the cause, then fix it.
 * WHY    "Make it faster" without a measurement is guessing. Interviewers want the order:
 *        measure first, find the cause, fix, measure again.
 * TOPIC  React `<Profiler>`; React DevTools Profiler; `memo`; "why did this render".
 * HOW    The demo has a list of rows and an input in the same parent. Typing changes the parent
 *        state, so every row renders again, even though no row changed. `<Profiler>` reports the
 *        real `actualDuration` of each commit. Switch "memo rows" on and the number drops.
 * TRADE-OFF  `memo` adds a prop comparison on every render. It pays off only when the skipped
 *        work is larger than the comparison. The alternative is to move the state down
 *        (so the rows never see it), which costs nothing.
 * SAY IT "I measure with the Profiler first, then fix the one thing it shows, then measure again."
 * SEE    apps/portal/vite.config.ts, apps/portal/src/shared/perf/perf-meter.ts, learn/react-internals/render-vs-commit
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Input, Label, Switch } from '@atlas/ui';
import { memo, Profiler, useState, useSyncExternalStore, type ProfilerOnRenderCallback } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, RenderCounter, Stat } from '../../components/index.ts';

// ---- A tiny store for the measurements ---------------------------------------------------
// WHY a store outside React: `onRender` runs during the commit. If it called setState on the
// component that owns the Profiler, that component would render again, the Profiler would
// report again, and we would loop forever. A separate reader component avoids that.

interface SampleStore {
  // Properties (not methods) so they can be passed on as plain functions.
  readonly push: (duration: number, phase: string) => void;
  readonly clear: () => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => readonly string[];
}

const MAX_SAMPLES = 8;

function createSampleStore(): SampleStore {
  let samples: readonly string[] = [];
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    push(duration, phase) {
      // A new array each time: useSyncExternalStore compares snapshots with Object.is.
      samples = [...samples, `${phase.padEnd(6)} ${duration.toFixed(2)} ms`].slice(-MAX_SAMPLES);
      emit();
    },
    clear() {
      samples = [];
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => samples,
  };
}

function SampleReader({ store }: { store: SampleStore }) {
  const lines = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const last = lines.at(-1);
  return (
    <div className="grid gap-2">
      <div aria-live="polite">
        <Stat label="Last commit (actualDuration)" value={last ? last.slice(7) : 'no data yet'} />
      </div>
      <LogView
        label="Last commits of the row list (measured)"
        lines={lines}
        empty="Type in the input. In a production build the Profiler is switched off, so this stays empty."
      />
    </div>
  );
}

// ---- The rows ----------------------------------------------------------------------------

interface Item {
  readonly id: number;
  readonly name: string;
}

// Module scope on purpose: the array never changes, so `memo` can compare `item` by reference.
const ITEMS: readonly Item[] = Array.from({ length: 300 }, (_, id) => ({ id, name: `Customer ${id + 1}` }));

/** Burns a little CPU so the cost of a render is large enough to see. Invented work, not a real feature. */
function simulatedWork(seed: number): number {
  let sum = 0;
  for (let i = 1; i < 4000; i += 1) sum += Math.sqrt(i * (seed + 1));
  return Math.round(sum) % 100;
}

function Row({ item, showCounter }: { item: Item; showCounter: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 border-b px-2 py-1 text-sm">
      <span>{item.name}</span>
      <span className="flex items-center gap-2">
        {showCounter ? <RenderCounter label="Row 1 renders" /> : null}
        <span className="font-mono text-xs text-muted-foreground">score {simulatedWork(item.id)}</span>
      </span>
    </li>
  );
}

// WHY memo: skip rendering a row when its props are the same as last time.
const MemoRow = memo(Row);

function RowList({ memoRows, store }: { memoRows: boolean; store: SampleStore }) {
  // `onRender` is called after each commit of everything inside this Profiler.
  const onRender: ProfilerOnRenderCallback = (_id, phase, actualDuration) => {
    store.push(actualDuration, phase);
  };
  const RowComponent = memoRows ? MemoRow : Row;
  return (
    <Profiler id="row-list" onRender={onRender}>
      <ul aria-label="Customers" className="max-h-56 overflow-y-auto rounded-md border bg-background">
        {ITEMS.map((item) => (
          <RowComponent key={item.id} item={item} showCounter={item.id === 0} />
        ))}
      </ul>
    </Profiler>
  );
}

function Demo() {
  const [text, setText] = useState('');
  const [memoRows, setMemoRows] = useState(false);
  // One store per mounted demo, created once.
  const [store] = useState(createSampleStore);

  return (
    <DemoFrame
      title="Profile a slow parent"
      instructions="Type in the input with 'memo rows' off, and watch the commit time and the row counter. Then switch it on and type again."
    >
      <div className="grid gap-1">
        <Label htmlFor="profiling-input">Unrelated text (parent state)</Label>
        <Input id="profiling-input" value={text} placeholder="Type here" onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Switch
          id="profiling-memo"
          checked={memoRows}
          onCheckedChange={(checked) => {
            // Changing the row type remounts the rows, so clear old numbers to keep the comparison fair.
            store.clear();
            setMemoRows(checked);
          }}
        />
        <Label htmlFor="profiling-memo">memo rows</Label>
        <Badge tone={memoRows ? 'success' : 'warning'}>
          {memoRows ? 'rows skipped when props match' : 'every row renders on every key'}
        </Badge>
        <RenderCounter label="Parent renders" />
      </div>
      <SampleReader store={store} />
      <RowList memoRows={memoRows} store={store} />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        Performance work has one rule: <strong>measure first</strong>. A render that feels slow may be fast, and the
        code you want to tune may not be the problem. The loop is: measure, find the cause, fix one thing, measure
        again.
      </p>
      <h3>The tools</h3>
      <ul>
        <li>
          <strong>React DevTools Profiler</strong>: record an interaction, then read the flame graph. Turn on
          &quot;Record why each component rendered&quot; to see the cause: props changed, state changed, hooks changed,
          or the parent rendered.
        </li>
        <li>
          <strong>
            <code>{'<Profiler>'}</code>
          </strong>
          : a component that reports <code>actualDuration</code> (time spent rendering its subtree in this commit) to
          your callback. It is how this demo gets its numbers. It does nothing in a normal production build.
        </li>
        <li>
          <strong>Browser Performance panel</strong>: shows the whole main thread, not only React.
        </li>
        <li>
          <strong>Bundle analyzer</strong>: <code>vite build --mode analyze</code> in Atlas writes a treemap of the
          bundle, so you can see what is big before you guess.
        </li>
      </ul>
      <h3>Why did this render?</h3>
      <p>
        A component renders when its state changes, when its parent renders, or when a context it reads changes. In the
        demo, typing changes the state of the parent. Every row is a child of that parent, so every row renders, even
        though no row got new data. <code>memo</code> tells React: &quot;skip this child when its props are the
        same.&quot; The first fix to think about, though, is to move the state down into a smaller component, so the
        rows are never touched.
      </p>
      <Compare
        beforeNote="Guessing: wrap everything in memo and useCallback, with no measurement. More code, and you do not know if it helped."
        before={`// "It feels slow, so memo everything."
const Row = memo(function Row({ item, onSelect }) { ... });
// onSelect is a new function on every render, so memo never skips.`}
        afterNote="Measure, find the cause, make the smallest fix, measure again."
        after={`// 1. Record in the Profiler: 300 rows render per key press.
// 2. Cause: the parent owns the input state.
// 3. Fix: memo the row and keep its props stable.
const MemoRow = memo(Row);
// 4. Record again: the commit time dropped.`}
      />
      <CodeBlock
        title="How the demo measures (the callback receives real numbers from React)"
        code={`<Profiler id="row-list" onRender={(id, phase, actualDuration) => {
  store.push(actualDuration, phase); // phase is 'mount' | 'update' | 'nested-update'
}}>
  <RowList />
</Profiler>`}
      />
      <h3>Where Atlas uses it</h3>
      <p>
        <code>vite.config.ts</code> has an <code>analyze</code> mode for the bundle.{' '}
        <code>shared/perf/perf-meter.ts</code> measures frames per second, long frames (over 50 ms) and widget renders
        with a <code>requestAnimationFrame</code> loop and plain counters. The live dashboard shows it in its
        performance meter, so you can compare batched and naive mode while data streams in. The identity graph reads FPS
        from the same meter through <code>useFps</code>. The meter does not use <code>{'<Profiler>'}</code>, because the
        hosted site is a production build where <code>onRender</code> does not run. All of these are measurements, not
        opinions.
      </p>
      <p>
        <strong>Honest note:</strong> the numbers above depend on your computer. The rows do a small amount of invented
        work so the effect is visible. Nothing here is a benchmark.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'performance/profiling',
  track: 'performance',
  title: 'Profiling: measure before you fix',
  summary:
    'Use the React Profiler to see why a list renders so often and how much time it costs, then fix the cause and measure again.',
  sayIt: 'I measure with the Profiler first, then fix the one thing it shows, then measure again.',
  order: 10,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/vite.config.ts',
      note: 'The "analyze" mode writes a bundle treemap (stats.html); also the named chunks.',
    },
    {
      path: 'apps/portal/src/shared/perf/perf-meter.ts',
      note: 'The FPS, long-frame and render meter: rAF timing and plain counters.',
    },
    {
      path: 'apps/portal/src/features/live-dashboard/components/PerfMeter.tsx',
      note: 'The live dashboard panel that reads the meter twice a second.',
    },
    {
      path: 'apps/portal/src/shared/perf/useFps.ts',
      note: 'FPS from the same meter, read once a second (used by the identity graph).',
    },
  ],
  questions: [
    {
      q: 'A screen feels slow. What do you do first?',
      a: 'I measure before I change anything. I record the slow interaction in the React DevTools Profiler, and I look at the Performance panel for non-React cost. I find which component is slow and why it rendered. Only then do I make the smallest fix. After the fix I record again to prove it helped.',
      pocket: 'Measure, find the cause, fix one thing, measure again.',
    },
    {
      q: 'How do you find out why a component rendered?',
      a: 'In React DevTools I turn on "Record why each component rendered" and record the interaction. It tells me if props, state, hooks or the parent caused the render. The most common cause is a parent that renders and passes new object or function props. Once I know the cause, the fix is usually clear: move state down, stabilise a prop, or memoise.',
      pocket: 'DevTools Profiler with "why did this render"; usually a parent render or an unstable prop.',
    },
    {
      q: 'What does the Profiler component report?',
      a: 'It calls onRender after each commit of its subtree. The callback gets the phase (mount or update), actualDuration (time spent rendering this commit) and baseDuration (the estimated time to render everything without memoisation). Comparing the two shows how much memo is saving. It is active in development and in the profiling build, not in a normal production build.',
      pocket: 'onRender gives phase, actualDuration and baseDuration for one subtree.',
    },
    {
      q: 'Is wrapping everything in memo a good idea?',
      a: 'No. memo adds a props comparison on every render, and it does nothing if a prop is a new object or function each time. It helps only when the skipped render is more expensive than the comparison. I try moving state down first, because that costs nothing. I add memo where the Profiler shows a real, repeated cost.',
      pocket: 'memo is a tool for measured cost, not a default.',
    },
  ],
});

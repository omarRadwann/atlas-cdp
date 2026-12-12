/**
 * WHAT   Lesson: derived state. If a value can be computed from other state, compute it.
 * WHY    Copying a value into its own state and syncing it with an effect causes an extra render,
 *        a frame with a wrong value, and a place for bugs when someone forgets to sync.
 * TOPIC  Derived state; `useState` + `useEffect` sync (the anti-pattern); computing in render; `useMemo`.
 * HOW    The demo shows two panels for the same list of prices. The left panel stores the total
 *        in state and syncs it later. The right panel computes the total while rendering.
 *        RenderCounters and a log show the extra render and the stale frame.
 * TRADE-OFF  Computing in render repeats the work each render. For cheap work this is fine; for
 *        heavy work, `useMemo` (or a selector) caches the result without adding state.
 * SAY IT "Never store what you can compute: derive it during render, and use useMemo only if it is slow."
 * SEE    docs/ARCHITECTURE.md, apps/portal/src/app/store/hooks.ts, learn/state/redux-toolkit
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button } from '@atlas/ui';
import { useEffect, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { Compare, DemoFrame, LogView, Prose, RenderCounter, Stat, Toolbar } from '../../components/index.ts';

const sum = (prices: readonly number[]) => prices.reduce((acc, price) => acc + price, 0);

/**
 * BAD: the total is its own state, copied from `items` after the render.
 * The lint rule `react-hooks/set-state-in-effect` forbids calling setState directly in an effect
 * body, because it is exactly this mistake. Here the sync runs in a timer, which has the same bug:
 * for a while the screen shows a total that does not match the list.
 */
function StoredTotal({
  items,
  delayMs,
  onLog,
}: {
  items: readonly number[];
  delayMs: number;
  onLog: (line: string) => void;
}) {
  const [total, setTotal] = useState(() => sum(items));
  useEffect(() => {
    // The timer stands in for "the effect runs after the paint" (true for many updates, though
    // React often flushes effects from a click before the paint). The delay is simulated and
    // adjustable only so the wrong frame is long enough to see.
    const timer = setTimeout(() => {
      const next = sum(items);
      setTotal(next);
      onLog(`effect synced stored total to ${next} (an extra render)`);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [items, delayMs, onLog]);

  const stale = total !== sum(items);
  return (
    <div className="grid content-start gap-2 rounded-md border bg-background p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong>Stored + synced with an effect</strong>
        <RenderCounter label="Renders" />
      </div>
      <div aria-live="polite" className="flex flex-wrap items-center gap-2">
        <Stat label="Total on screen" value={total} tone={stale ? 'bad' : 'good'} />
        {stale ? <Badge tone="danger">stale: list says {sum(items)}</Badge> : <Badge tone="success">in sync</Badge>}
      </div>
    </div>
  );
}

/** GOOD: no state. The total is computed from `items` during render, so it cannot be wrong. */
function ComputedTotal({ items }: { items: readonly number[] }) {
  // For heavy work you could write useMemo(() => sum(items), [items]). It only caches; it adds no state.
  const total = sum(items);
  return (
    <div className="grid content-start gap-2 rounded-md border bg-background p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong>Computed during render</strong>
        <RenderCounter label="Renders" />
      </div>
      <div aria-live="polite" className="flex flex-wrap items-center gap-2">
        <Stat label="Total on screen" value={total} tone="good" />
        <Badge tone="success">always in sync</Badge>
      </div>
    </div>
  );
}

function Demo() {
  const [items, setItems] = useState<readonly number[]>([10, 20]);
  const [delayMs, setDelayMs] = useState(600);
  const [log, setLog] = useState<string[]>([]);
  // The log callback is passed to a child effect, so it must keep the same identity.
  const [onLog] = useState(() => (line: string) => setLog((lines) => [...lines, line].slice(-20)));

  return (
    <DemoFrame
      title="Same list, two ways to get the total"
      instructions="Add an item. The left total is wrong for a moment, then the effect fixes it with a second render. The right total is right in the same render. Increase the delay to see the wrong frame longer."
    >
      <Toolbar label="List actions">
        <Button
          size="sm"
          onClick={() => {
            const price = (items.length + 1) * 10;
            setItems([...items, price]);
            onLog(`you added an item priced ${price}`);
          }}
        >
          Add item
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={items.length === 0}
          onClick={() => {
            setItems(items.slice(0, -1));
            onLog('you removed the last item');
          }}
        >
          Remove last item
        </Button>
        <label className="inline-flex items-center gap-2 text-sm">
          Simulated sync delay: {delayMs} ms
          <input
            type="range"
            min={0}
            max={1500}
            step={100}
            value={delayMs}
            onChange={(e) => setDelayMs(Number(e.target.value))}
          />
        </label>
      </Toolbar>
      <p className="text-sm" aria-live="polite">
        Prices in the list: {items.length === 0 ? '(empty)' : items.join(' + ')}
      </p>
      <div className="grid gap-2 md:grid-cols-2">
        <StoredTotal items={items} delayMs={delayMs} onLog={onLog} />
        <ComputedTotal items={items} />
      </div>
      <LogView label="Event log" lines={log} empty="Add an item to see what happens." />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Derived state</strong> is any value you can calculate from other state or props: a total, a filtered
        list, a flag such as &quot;is the pipeline valid?&quot;. ARCHITECTURE.md section 6 gives it one home: computed
        during render or in a selector. The rule is short: <strong>never store what you can compute</strong>.
      </p>
      <h3>Why a stored copy is a bug waiting to happen</h3>
      <ul>
        <li>
          React renders once with the new list and the <em>old</em> copy. Only after that does the effect run and set
          the copy. That is always a second render. The user can also see a frame with the wrong value: after a click
          React often runs the effect before the paint, but in other cases it runs after the paint.
        </li>
        <li>You must remember to sync in every place the source can change. One missed place is a bug.</li>
        <li>
          The React docs call this &quot;you might not need an effect&quot;. Atlas turns on the lint rule{' '}
          <code>react-hooks/set-state-in-effect</code> to catch it.
        </li>
      </ul>
      <Compare
        beforeNote="The total is copied into state and synced in an effect. Two renders, one wrong frame."
        before={`const [total, setTotal] = useState(0);
useEffect(() => {
  setTotal(items.reduce((a, b) => a + b, 0));  // extra render
}, [items]);`}
        afterNote="The total is computed in render. One render, always right."
        after={`const total = items.reduce((a, b) => a + b, 0);

// If the work is slow, cache it. Still no state:
const total2 = useMemo(() => expensiveSum(items), [items]);`}
      />
      <h3>How Atlas uses it</h3>
      <p>
        Redux selectors such as <code>selectFlagEnabled</code> and <code>useHasPermission</code> compute their answer
        from the store; nothing is copied. Query data is read from the query and filtered during render. The URL holds
        the filters, and the visible list is derived from both.
      </p>
      <p>
        <strong>PITFALL:</strong> <code>useState(props.value)</code> only reads the prop on the first render. Later
        changes of the prop are ignored. If the value is truly derived, do not put it in state at all. If you need a
        reset when an id changes, give the component a <code>key</code>.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'state/derived-state',
  track: 'state',
  title: 'Derived state',
  summary:
    'Why a value that can be computed should not be stored, and how an effect-synced copy causes extra renders and stale frames.',
  sayIt: 'Never store what you can compute: derive it during render, and reach for useMemo only if it is slow.',
  order: 60,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'docs/ARCHITECTURE.md', note: 'Section 6: derived state is computed during render or in a selector.' },
    {
      path: 'apps/portal/src/app/store/hooks.ts',
      note: 'useHasPermission and useFlag compute a boolean from the store, with no copy.',
    },
    { path: 'apps/portal/src/app/store/flags-slice.ts', note: 'selectFlagEnabled: a selector, not stored state.' },
  ],
  questions: [
    {
      q: 'What is derived state and why should you not store it?',
      a: 'Derived state is a value that can be calculated from other state or props, like a total or a filtered list. If I store it, I now have two sources of truth and I must keep them in sync. The sync usually happens in an effect, which adds a render and a frame with a wrong value. If I compute it during render, it is always right and there is less code.',
      pocket: 'Compute it, do not copy it: one source of truth.',
    },
    {
      q: 'When is useMemo the right tool for derived data?',
      a: 'When the calculation is slow, or when the result must keep the same reference to avoid re-renders of children. useMemo only caches the computed value; it does not add state, so there is nothing to sync. For cheap work like a sum of ten numbers, I skip it. I measure first, because useMemo also has a cost.',
      pocket: 'useMemo caches a computed value; use it for slow work or stable references.',
    },
    {
      q: 'You see useEffect that calls setState from props. What do you do?',
      a: 'It is usually derived state. I first try to compute the value during render. If the state should reset when an id changes, I use a key on the component, or store the id and compare it during render. I use an effect only to sync with something outside React, such as a subscription or a timer. This also fixes the extra render.',
      pocket: 'Compute in render, or reset with a key; effects are for outside systems.',
    },
  ],
});

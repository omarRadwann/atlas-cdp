/**
 * WHAT   Lesson: `useDeferredValue`: keep an input instant while a slow list renders with a
 *        value that lags behind.
 * WHY    Search-as-you-type over a large list is the most common case of "typing feels slow".
 * TOPIC  React internals: deferred values, background re-render, memo as a requirement,
 *        stale-while-updating UI.
 * HOW    An input filters 300 slow rows. Two switches: "use useDeferredValue" and "memo the
 *        list". Only both together keep typing smooth: React renders the input with the new
 *        text first, then re-renders the memoised list with the deferred text in the background.
 * TRADE-OFF  The list shows old results for a moment; we dim it so the user knows. Works only
 *        when the slow part is a separate, memoised component.
 * SAY IT "useDeferredValue gives a lagging copy of a value; with a memoised child the urgent render skips the slow part, and React renders it in the background."
 * SEE    apps/portal/src/features/learn/pages/LearnHomePage.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Input, Label, cn } from '@atlas/ui';
import { memo, useDeferredValue, useId, useState } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { slowDown } from './kit.tsx';

const CITIES = ['Dubai', 'Riyadh', 'Doha', 'Muscat', 'Manama', 'Kuwait City', 'Abu Dhabi', 'Jeddah'];
const ROWS = Array.from({ length: 300 }, (_, i) => `Customer ${i + 1} · ${CITIES[i % CITIES.length] ?? ''}`);

function SlowItem({ text }: { text: string }) {
  slowDown(0.6); // about 0.6 ms per row
  return <li className="truncate text-xs">{text}</li>;
}

function ResultsView({ query }: { query: string }) {
  const q = query.toLowerCase();
  const rows = ROWS.filter((row) => row.toLowerCase().includes(q));
  return (
    <ul className="grid max-h-40 grid-cols-2 gap-x-4 overflow-auto sm:grid-cols-3" aria-label="Results">
      {rows.map((row) => (
        <SlowItem key={row} text={row} />
      ))}
    </ul>
  );
}
// PITFALL: without memo, the URGENT render (new input text) re-renders the list too, with the old
// deferred value, and that is already slow. memo lets React skip it when the deferred value is unchanged.
const MemoResults = memo(ResultsView);

function Demo() {
  const [text, setText] = useState('');
  const [defer, setDefer] = useState(true);
  const [memoOn, setMemoOn] = useState(true);
  const deferred = useDeferredValue(text);
  const inputId = useId();
  const query = defer ? deferred : text;
  const isStale = defer && text !== deferred;
  const Results = memoOn ? MemoResults : ResultsView;

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledSwitch label="Use useDeferredValue" checked={defer} onCheckedChange={setDefer} />
        <LabeledSwitch label="Wrap the list in memo()" checked={memoOn} onCheckedChange={setMemoOn} />
      </div>
      <div className="grid max-w-sm gap-1.5">
        <Label htmlFor={inputId}>Filter customers (type fast, for example &ldquo;dubai&rdquo;)</Label>
        <Input id={inputId} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        input: &ldquo;{text}&rdquo; · list uses: &ldquo;{query}&rdquo; {isStale ? '(stale, updating…)' : ''}
      </p>
      <div className={cn('rounded-md border p-2 transition-opacity', isStale && 'opacity-60')}>
        <Results query={query} />
      </div>
      <Callout tone="tip">
        Try the four combinations. Deferred + memo: letters appear at once and the list follows. Deferred without memo:
        still laggy, because every key press also re-renders the slow list. Memo without deferred: laggy, because the
        list gets the new text in the urgent render.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        <code>useDeferredValue(value)</code> returns a copy of <code>value</code> that may lag behind. When the value
        changes, React does two renders:
      </p>
      <ol>
        <li>
          An <strong>urgent</strong> render with the new value but the <em>old</em> deferred value. The input updates at
          once.
        </li>
        <li>
          A <strong>background</strong> render (transition priority) with the new deferred value. It can be interrupted
          by the next key press, in which case React starts again with the newest text.
        </li>
      </ol>
      <CodeBlock
        title="The pattern"
        highlight={[2, 6]}
        code={`const [query, setQuery] = useState('');
const deferredQuery = useDeferredValue(query);
const isStale = query !== deferredQuery;
<>
  <input value={query} onChange={(e) => setQuery(e.target.value)} />
  <SlowList query={deferredQuery} />   {/* SlowList = memo(...) */}
</>`}
      />
      <p>
        The memo matters: in the urgent render the deferred value is still the old one, and memo lets React skip the
        slow list entirely. Without memo the urgent render is slow anyway and nothing is gained.
      </p>
      <h3>Compared with debounce</h3>
      <ul>
        <li>No fixed delay: on a fast device the list updates almost at once.</li>
        <li>Interrupted work is thrown away, so the list never renders an outdated query after a newer one.</li>
        <li>
          It does not reduce network requests; for fetching you may still debounce or cancel with AbortController.
        </li>
      </ul>
      <Callout tone="info">
        React 19 added an initial value: <code>useDeferredValue(value, initialValue)</code> renders first with{' '}
        <code>initialValue</code>, then with <code>value</code> in the background.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/use-deferred-value',
  track: 'react-internals',
  order: 7,
  title: 'useDeferredValue',
  summary:
    'Keep the input urgent and let a memoised slow list render with a lagging copy of the value in the background.',
  sayIt:
    'useDeferredValue gives me a lagging copy of a value: the urgent render updates the input and skips the memoised slow list, and React renders the list with the new value at transition priority.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/pages/LearnHomePage.tsx',
      note: 'The Learn search filters the lessons with a deferred query and dims stale results.',
    },
  ],
  questions: [
    {
      q: 'How does useDeferredValue work?',
      a: 'When the value changes, React first re-renders with the old deferred value, so urgent parts like the input update at once. Then it schedules a second render at transition priority with the new value. That render runs in the background and is interrupted if the value changes again. Comparing the value with the deferred value tells you whether the UI is stale.',
      pocket: 'Urgent render with the old value, background render with the new one.',
    },
    {
      q: 'Why does useDeferredValue often need memo?',
      a: 'In the urgent render, the slow component still receives the old deferred value. If it is not memoised, React renders it anyway because its parent rendered, so the urgent render is slow and typing lags. With memo and an unchanged deferred value, React skips the slow subtree in the urgent render. The expensive work then happens only in the interruptible background render.',
      pocket: 'memo lets the urgent render skip the slow child.',
    },
    {
      q: 'useDeferredValue or debounce for a search box?',
      a: 'For rendering a large local list, useDeferredValue is better: no fixed delay, it adapts to the device, and stale work is discarded. For server search, the problem is the number of requests, which useDeferredValue does not reduce. There I would debounce the request or cancel old ones with AbortController, and TanStack Query can keep previous data while loading. The two can be combined.',
      pocket: 'Deferred for rendering cost, debounce or cancel for network cost.',
    },
  ],
});

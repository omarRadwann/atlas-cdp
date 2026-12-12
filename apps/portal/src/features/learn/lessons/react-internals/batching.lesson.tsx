/**
 * WHAT   Lesson: automatic batching (many state updates, one render), `flushSync`, and why
 *        updater functions matter when you queue several updates.
 * WHY    "Why did my component render once, not three times?" and "why is my count only +1?"
 *        are classic interview questions and real bugs.
 * TOPIC  React internals: the update queue, automatic batching (React 18+), flushSync,
 *        state snapshots and updater functions.
 * HOW    Each button makes three state updates in a different context (event handler, timeout,
 *        promise, flushSync). A layout effect counts commits; 150 ms later the demo shows how
 *        many commits the action caused.
 * TRADE-OFF  flushSync forces a synchronous render; it is an escape hatch (for example to
 *        measure DOM right after an update), not a performance tool.
 * SAY IT "Since React 18 all updates in the same tick are batched into one render, wherever they come from; flushSync opts out."
 * SEE    learn/react-internals/render-vs-commit
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Button } from '@atlas/ui';
import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Callout, CodeBlock, Compare, RenderCounter } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { Stat } from './kit.tsx';

function Demo() {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [c, setC] = useState(0);
  const [count, setCount] = useState(0);
  const [result, setResult] = useState<string>('Press a button.');
  const commits = useRef(0);

  // Counts every commit of this component (no dependency array on purpose).
  useLayoutEffect(() => {
    commits.current += 1;
  });

  /** Runs an action and reports how many commits it caused. */
  function measure(label: string, action: () => void | Promise<void>) {
    const before = commits.current;
    void Promise.resolve(action()).then(() => {
      window.setTimeout(() => {
        const caused = commits.current - before;
        setResult(`${label}: 3 updates caused ${caused} commit${caused === 1 ? '' : 's'}.`);
      }, 150);
    });
  }

  const bumpAll = () => {
    setA((x) => x + 1);
    setB((x) => x + 1);
    setC((x) => x + 1);
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => measure('Click handler', bumpAll)}>In a click handler</Button>
        <Button
          variant="outline"
          onClick={() =>
            measure(
              'setTimeout',
              () =>
                new Promise((done) =>
                  window.setTimeout(() => {
                    bumpAll();
                    done();
                  }, 0),
                ),
            )
          }
        >
          In a setTimeout
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            measure('After await', async () => {
              await Promise.resolve();
              bumpAll();
            })
          }
        >
          After an await
        </Button>
        <Button
          variant="danger"
          onClick={() =>
            measure('flushSync x3', () => {
              flushSync(() => setA((x) => x + 1));
              flushSync(() => setB((x) => x + 1));
              flushSync(() => setC((x) => x + 1));
            })
          }
        >
          With flushSync
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="a" value={a} />
        <Stat label="b" value={b} />
        <Stat label="c" value={c} />
        <div className="grid content-center justify-items-start rounded-md border px-3 py-2">
          <RenderCounter label="Total commits" />
        </div>
      </div>
      <p className="font-medium" role="status">
        {result}
      </p>

      <h3 className="text-sm font-semibold">Updater functions</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          onClick={() => {
            setCount(count + 1);
            setCount(count + 1);
            setCount(count + 1);
          }}
        >
          setCount(count + 1) x3
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setCount((n) => n + 1);
            setCount((n) => n + 1);
            setCount((n) => n + 1);
          }}
        >
          setCount(n =&gt; n + 1) x3
        </Button>
        <Button variant="ghost" onClick={() => setCount(0)}>
          Reset
        </Button>
        <span className="font-mono text-lg" aria-live="polite">
          count = {count}
        </span>
      </div>
      <Callout tone="tip">
        The first button adds 1, not 3: all three calls read the same <code>count</code> from this render&apos;s
        snapshot. The second adds 3: React runs the queued updater functions one after another, each with the latest
        value.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        Calling <code>setState</code> does not render right away. React puts the update in a queue on the fiber and
        schedules a render. Updates scheduled in the same tick are <strong>batched</strong>: React renders once with all
        of them applied.
      </p>
      <ul>
        <li>
          <strong>React 17:</strong> batching only inside React event handlers. Updates in <code>setTimeout</code>,
          promises or native listeners rendered once per call.
        </li>
        <li>
          <strong>React 18+ with createRoot:</strong> automatic batching everywhere: handlers, timeouts, promises,
          native events.
        </li>
      </ul>
      <h3>State is a snapshot</h3>
      <p>
        Inside one render, <code>count</code> is a constant. <code>setCount(count + 1)</code> three times means
        &ldquo;set it to 1&rdquo; three times. Pass an updater function when the next value depends on the previous one.
      </p>
      <Compare
        before={<CodeBlock code={`setCount(count + 1);\nsetCount(count + 1); // still count + 1`} />}
        after={<CodeBlock code={`setCount((n) => n + 1);\nsetCount((n) => n + 1); // +2`} />}
      />
      <h3>Opting out with flushSync</h3>
      <CodeBlock
        code={`flushSync(() => setItems(next)); // render and commit NOW
listRef.current?.lastElementChild?.scrollIntoView(); // the new item is already in the DOM`}
      />
      <Callout tone="pitfall">
        <code>flushSync</code> inside an effect or during render triggers a warning and hurts performance. Use it only
        in event handlers when you must read the DOM right after an update.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/batching',
  track: 'react-internals',
  order: 4,
  title: 'Batching and state updates',
  summary: 'Several setState calls in one tick become one render; updater functions read the latest queued value.',
  sayIt:
    'React batches all updates in the same tick into one render since React 18, state is a snapshot per render, so I use updater functions when the next state depends on the previous one.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/batching/index.ts',
      note: 'Atlas batches socket events itself too: many messages, one store update per frame.',
    },
    {
      path: 'apps/portal/src/features/learn/components/Quiz.tsx',
      note: 'Updater functions (setGrades(g => ...)) when the next state depends on the old one.',
    },
  ],
  questions: [
    {
      q: 'What is automatic batching in React 18?',
      a: 'Batching means React groups several state updates into a single render. Before React 18 this only happened inside React event handlers. With createRoot in React 18 and later, updates are batched wherever they come from: timeouts, promises, native event listeners. This removes wasted renders and avoids showing half-updated state. You can opt out for one update with flushSync.',
      pocket: 'All updates in one tick, one render, from any source.',
    },
    {
      q: 'Why does calling setCount(count + 1) three times only add one?',
      a: 'In each render, count is a constant snapshot of the state. The three calls all compute the same value from that snapshot, so they all ask for the same next value. React processes the queue and the result is count + 1. If the next value depends on the previous one, pass an updater function, setCount(c => c + 1), and React applies the functions in order.',
      pocket: 'State is a snapshot; use updater functions for chained updates.',
    },
    {
      q: 'When would you use flushSync?',
      a: 'flushSync forces React to render and commit the updates inside its callback synchronously. It is useful when you must read or act on the DOM immediately after a state change, for example scrolling to a newly added item or managing focus for an integration with a non-React library. It is slower because it skips batching and concurrent scheduling. Avoid it in render and effects.',
      pocket: 'flushSync is an escape hatch to commit right now, usually to read the DOM.',
    },
  ],
});

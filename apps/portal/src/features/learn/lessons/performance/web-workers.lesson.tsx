/**
 * WHAT   Lesson: Web Workers. Run heavy JavaScript on another thread so the page stays smooth.
 * WHY    JavaScript on the main thread shares one thread with rendering and input. A long loop
 *        freezes animations, typing and scrolling. Atlas runs its identity graph layout in a worker.
 * TOPIC  Web Workers; main-thread blocking; `postMessage`; typed message protocol.
 * HOW    The demo counts primes. In "main thread" mode the loop runs in the click handler and
 *        the animation stops. In "worker" mode a module worker does the same loop and the
 *        animation keeps going. A `requestAnimationFrame` meter reports the longest gap
 *        between two frames, measured live.
 * TRADE-OFF  A worker cannot touch the DOM, messages are copied, and starting one has a cost.
 *        It is worth it only for work that takes tens of milliseconds or more.
 * SAY IT "A worker moves the heavy loop to another thread, so input and animation never wait for it."
 * SEE    apps/portal/src/features/learn/lessons/performance/web-workers.worker.ts,
 *        apps/portal/src/features/identity-graph/worker/protocol.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label } from '@atlas/ui';
import { useEffect, useRef, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';
import { countPrimes, isWorkerResponse, type WorkerRequest } from './web-workers.work.ts';

type Mode = 'main' | 'worker';

interface Result {
  readonly mode: Mode;
  readonly limit: number;
  readonly count: number;
  readonly ms: number;
}

/**
 * Animation and frame meter. It runs on requestAnimationFrame, which needs a free main thread.
 * WHY refs and not state: we update 60 times a second. Writing to the DOM directly avoids 60 renders a second.
 */
function FrameMeter() {
  const bar = useRef<HTMLDivElement>(null);
  const gapOutput = useRef<HTMLOutputElement>(null);
  const framesOutput = useRef<HTMLOutputElement>(null);

  useEffect(() => {
    let frameId = 0;
    let last = performance.now();
    let longest = 0;
    let frames = 0;
    const tick = (now: number) => {
      const gap = now - last;
      last = now;
      frames += 1;
      if (frames > 1 && gap > longest) longest = gap;
      if (bar.current) bar.current.style.transform = `translateX(${((now / 8) % 240).toFixed(0)}px)`;
      if (framesOutput.current) framesOutput.current.textContent = String(frames);
      if (gapOutput.current) gapOutput.current.textContent = `${longest.toFixed(0)} ms`;
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    // Cleanup: stop the loop when the demo unmounts.
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div className="grid gap-2">
      <div className="h-6 w-72 max-w-full overflow-hidden rounded-md border bg-background" dir="ltr" aria-hidden>
        <div ref={bar} className="h-full w-3 rounded-sm bg-primary" />
      </div>
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Frames drawn" value={<output ref={framesOutput}>0</output>} />
        <Stat label="Longest gap between frames" value={<output ref={gapOutput}>0 ms</output>} />
      </div>
    </div>
  );
}

/**
 * Start a stopwatch; call the returned function to read the elapsed ms.
 * WHY a helper: performance.now() is impure, so it must run in handlers, never during render.
 */
function startStopwatch(): () => number {
  const started = performance.now();
  return () => performance.now() - started;
}

const WORKER_SUPPORTED = typeof Worker !== 'undefined';

function Demo() {
  // The slider counts in steps of 100,000 (1 to 30 means 100,000 to 3,000,000), and the name says so.
  const [limitInHundredThousands, setLimitInHundredThousands] = useState(2);
  const [mode, setMode] = useState<Mode>('main');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestId = useRef(0);

  // Terminate the worker when the demo unmounts. A forgotten worker keeps running and keeps memory.
  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  const limit = Math.round(limitInHundredThousands * 100_000);

  const runOnMainThread = () => {
    setRunning(true);
    // PITFALL: this loop blocks the page. Nothing else (animation, typing) can run until it ends.
    const elapsed = startStopwatch();
    const count = countPrimes(limit);
    const ms = elapsed();
    setResult({ mode: 'main', limit, count, ms });
    setRunning(false);
  };

  const runInWorker = () => {
    if (!WORKER_SUPPORTED) return;
    // Start a fresh worker for each run, and stop the old one: that also cancels a run in progress.
    workerRef.current?.terminate();
    const worker = new Worker(new URL('./web-workers.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    requestId.current += 1;
    const id = requestId.current;
    setRunning(true);
    const elapsed = startStopwatch();
    worker.addEventListener('message', (event: MessageEvent<unknown>) => {
      const message = event.data;
      if (!isWorkerResponse(message) || message.id !== id) return;
      if (message.type === 'done') {
        // Total time includes sending the message; the worker also reports its own loop time.
        setResult({ mode: 'worker', limit, count: message.count, ms: elapsed() });
      }
      setRunning(false);
    });
    worker.addEventListener('error', () => setRunning(false));
    const request: WorkerRequest = { type: 'count', id, limit };
    worker.postMessage(request);
  };

  const run = () => (mode === 'main' ? runOnMainThread() : runInWorker());

  return (
    <DemoFrame
      title="Main thread or worker?"
      instructions="Pick a mode and press Run. Watch the moving bar and the longest gap between frames. The bar stops in main-thread mode."
    >
      <FrameMeter />
      <div className="flex flex-wrap items-center gap-3">
        <Label htmlFor="worker-limit">Count primes up to {limit.toLocaleString('en-US')}</Label>
        <input
          id="worker-limit"
          type="range"
          min={1}
          max={30}
          value={limitInHundredThousands}
          onChange={(e) => setLimitInHundredThousands(Number(e.target.value))}
        />
      </div>
      <Toolbar label="Mode">
        <Button
          size="sm"
          variant={mode === 'main' ? 'primary' : 'outline'}
          aria-pressed={mode === 'main'}
          onClick={() => setMode('main')}
        >
          Main thread
        </Button>
        <Button
          size="sm"
          variant={mode === 'worker' ? 'primary' : 'outline'}
          aria-pressed={mode === 'worker'}
          onClick={() => setMode('worker')}
          disabled={!WORKER_SUPPORTED}
        >
          Web worker
        </Button>
        <Button size="sm" variant="secondary" onClick={run} disabled={running}>
          Run
        </Button>
        {running ? <Badge tone="warning">running</Badge> : null}
      </Toolbar>
      {WORKER_SUPPORTED ? null : (
        <p role="note" className="text-sm text-warning-soft-foreground">
          This environment has no Web Worker support (for example the test runner). Main-thread mode still works.
        </p>
      )}
      <div aria-live="polite" className="text-sm">
        {result ? (
          <p>
            <strong>{result.mode === 'main' ? 'Main thread' : 'Web worker'}</strong>:{' '}
            {result.count.toLocaleString('en-US')} primes up to {result.limit.toLocaleString('en-US')}, took{' '}
            {result.ms.toFixed(0)} ms (measured).
          </p>
        ) : (
          <p className="text-muted-foreground">No run yet.</p>
        )}
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The browser runs your JavaScript, rendering and input handling on <strong>one main thread</strong>. If a
        function takes 400 ms, the page cannot paint, scroll or react for 400 ms. This is a <em>long task</em>, and
        users feel it as a freeze.
      </p>
      <p>
        A <strong>Web Worker</strong> is a second thread. It runs its own JavaScript, has no access to the DOM, and
        talks to the page by messages. Heavy pure work (parsing, sorting, layout maths) belongs there.
      </p>
      <CodeBlock
        title="Create the worker (Vite builds this exact pattern as a separate file)"
        code={`const worker = new Worker(
  new URL('./web-workers.worker.ts', import.meta.url),
  { type: 'module' },
);
worker.postMessage({ type: 'count', id: 1, limit: 3_000_000 });
worker.addEventListener('message', (e) => { /* narrow e.data, then use it */ });
// Always clean up:
worker.terminate();`}
      />
      <h3>A typed message protocol</h3>
      <p>
        Messages cross a thread boundary, so write them as a <strong>discriminated union</strong>: every message has a{' '}
        <code>type</code>, and TypeScript narrows the rest of the fields from it. Also check the data at runtime with a
        type guard, because the compiler cannot see across the boundary. Add an <code>id</code> so a late answer from an
        old request can be ignored.
      </p>
      <CodeBlock
        code={`type WorkerResponse =
  | { type: 'done'; id: number; count: number; ms: number }
  | { type: 'error'; id: number; message: string };`}
      />
      <Compare
        beforeNote="The loop runs in the click handler. The whole page waits."
        before={`function onClick() {
  setResult(countPrimes(5_000_000)); // freezes the page
}`}
        afterNote="The loop runs in a worker. The handler returns at once and the answer arrives as a message."
        after={`function onClick() {
  worker.postMessage({ type: 'count', id, limit: 5_000_000 });
}
worker.onmessage = (e) => setResult(e.data.count);`}
      />
      <h3>Rules of thumb</h3>
      <ul>
        <li>Move work that is pure and takes more than about 50 ms. Smaller work is not worth the message cost.</li>
        <li>Messages are copied (structured clone). For big arrays, transfer the buffer instead of copying it.</li>
        <li>Terminate the worker when the component unmounts, and ignore answers for old request ids.</li>
        <li>A worker cannot read the DOM or React state. Pass it plain data.</li>
      </ul>
      <p>
        <strong>In Atlas:</strong> the identity graph runs its d3 force layout in a module worker, so dragging and
        zooming stay smooth while positions are computed. The worker sends positions as a <code>Float32Array</code> and{' '}
        <em>transfers</em> its buffer instead of copying it, and every run has an id so stale results are dropped. When
        workers are not available (for example in jsdom), <code>layout-client.ts</code> runs the same engine on the main
        thread.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'performance/web-workers',
  track: 'performance',
  title: 'Web Workers: keep the main thread free',
  summary:
    'Run a heavy function on the main thread and in a worker, and watch the animation freeze in one case and not in the other.',
  sayIt: 'A worker moves the heavy loop to another thread, so input and animation never wait for it.',
  order: 40,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lessons/performance/web-workers.worker.ts',
      note: 'The module worker used by this demo, with its typed protocol.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/worker/protocol.ts',
      note: 'The identity graph worker protocol: typed messages, run ids, transferred Float32Arrays.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/worker/layout-engine.ts',
      note: 'The force-layout engine that runs inside the worker.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/worker/layout-client.ts',
      note: 'The page-side port, with a main-thread fallback when there is no Worker.',
    },
  ],
  questions: [
    {
      q: 'When would you use a Web Worker?',
      a: 'I use one for heavy, pure work that blocks the main thread for more than about 50 ms. Examples are parsing a large file, sorting or filtering a big set, and graph layout maths. The main thread then stays free for rendering and input. I do not use one for small tasks, because messages and startup have a cost.',
      pocket: 'Heavy pure work over ~50 ms; not small tasks.',
    },
    {
      q: 'What can a worker not do?',
      a: 'It cannot touch the DOM, and it cannot read React state. It has its own global scope with no window object. It talks to the page only by messages, which are copied with structured clone. Functions and class instances with methods cannot be sent. So I send plain data and render the result on the main thread.',
      pocket: 'No DOM, no shared state; plain data by message.',
    },
    {
      q: 'How do you type messages between a page and a worker?',
      a: 'I define a discriminated union for requests and one for responses, each with a type field and a request id. TypeScript then narrows the fields by type. Because data crosses a thread boundary, I also add a runtime type guard before I trust a message. The id lets me ignore a late answer from an older request.',
      pocket: 'Discriminated unions plus a runtime guard and a request id.',
    },
    {
      q: 'How do you avoid copying large data to a worker?',
      a: 'postMessage copies data by default, which can be slow for big arrays. I can pass a transfer list with ArrayBuffers, which moves ownership to the other thread at no copy cost. The sender can no longer use that buffer. For shared state, SharedArrayBuffer exists but needs special headers and careful locking. I also remember to terminate workers I no longer need.',
      pocket: 'Transfer ArrayBuffers instead of copying; terminate when done.',
    },
  ],
});

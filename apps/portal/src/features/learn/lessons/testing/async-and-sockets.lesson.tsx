/**
 * WHAT   Lesson: testing time-based and socket-driven code with fake time and a fake client.
 * WHY    Real-time code waits for timers and messages. Tests that really wait are slow and flaky.
 *        Atlas injects the clock and the socket, so tests control both.
 * TOPIC  Testing async code: findBy / waitFor, fake timers, manual scheduler, test doubles.
 * HOW    The demo uses the real `createBatcher` and `createManualScheduler` from `@atlas/domain`
 *        and the real `FakeRealtimeClient`. The reader emits fake socket events, then moves the
 *        clock by hand with "advance 100 ms" or "advance 250 ms" and watches when a batch flushes.
 * TRADE-OFF  A fake clock proves the logic, not the real browser timers. Real timers are covered
 *        by one e2e test of the live dashboard.
 * SAY IT "Inject time and the socket, then the test decides when time passes and what arrives."
 * SEE    packages/domain/src/batching/batching.test.ts, apps/portal/src/shared/realtime/realtime-client.test.ts, apps/portal/src/shared/test/fake-realtime-client.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { createBatcher, createManualScheduler, type Batcher } from '@atlas/domain';
import { Badge, Button, Label, Select } from '@atlas/ui';
import { useEffect, useState } from 'react';
// NOTE: a runtime import of a test helper, so FakeRealtimeClient ships in the Learn chunk. The file
// itself imports only types, so no test library comes with it.
import { FakeRealtimeClient } from '@/shared/test/fake-realtime-client.ts';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

const TOPIC = 'events';

interface Lab {
  readonly client: FakeRealtimeClient;
  readonly advance: (ms: number) => void;
  readonly now: () => number;
  readonly size: () => number;
  readonly dispose: () => void;
}

interface LabCallbacks {
  /** Called with the flushed items and the fake time of the flush. */
  readonly onFlush: (items: readonly number[], at: number) => void;
  /** Called when an event arrives from the fake socket, before it is batched. */
  readonly onEvent: (n: number, at: number) => void;
  readonly onSnapshot: (at: number) => void;
}

/**
 * Wires fake socket -> batcher -> manual scheduler. No real timer and no real socket exist here.
 * WHY a factory outside React: the wiring is plain code, so it is easy to read and test.
 */
function createLab(maxWaitMs: number, maxSize: number, cb: LabCallbacks): Lab {
  const scheduler = createManualScheduler();
  const batcher: Batcher<number> = createBatcher<number>({
    scheduler,
    maxWaitMs,
    maxSize,
    onFlush: (items) => {
      cb.onFlush(items, scheduler.now());
    },
  });
  const client = new FakeRealtimeClient();
  const unsubscribe = client.subscribe(TOPIC, {
    onEvent: (event) => {
      // The fake gives each event the next sequence number, like the real server.
      cb.onEvent(event.seq, scheduler.now());
      batcher.push(event.seq);
    },
    onSnapshot: () => {
      cb.onSnapshot(scheduler.now());
    },
  });
  return {
    client,
    advance: (ms) => {
      scheduler.advance(ms);
    },
    now: () => scheduler.now(),
    size: () => batcher.size(),
    dispose: () => {
      unsubscribe();
      batcher.dispose();
    },
  };
}

const WAIT_OPTIONS = [
  { value: '100', label: 'maxWaitMs = 100' },
  { value: '200', label: 'maxWaitMs = 200' },
  { value: '500', label: 'maxWaitMs = 500' },
] as const;
const SIZE_OPTIONS = [
  { value: '3', label: 'maxSize = 3' },
  { value: '5', label: 'maxSize = 5' },
  { value: '500', label: 'maxSize = 500 (default)' },
] as const;

function BatcherLab({ maxWaitMs, maxSize }: { maxWaitMs: number; maxSize: number }) {
  const [log, setLog] = useState<readonly string[]>([]);
  const [now, setNow] = useState(0);
  const [waiting, setWaiting] = useState(0);
  const [flushes, setFlushes] = useState(0);
  const [status, setStatus] = useState('idle');

  const add = (line: string) => {
    setLog((prev) => [...prev, line]);
  };

  // WHY useState(() => ...): one lab per mounted lesson, created once. The parent changes `key` to start a new one.
  const [lab] = useState(() =>
    createLab(maxWaitMs, maxSize, {
      onFlush: (items, at) => {
        setFlushes((n) => n + 1);
        add(
          `t=${String(at)} ms  FLUSH ${String(items.length)} event(s): ${items.map((n) => `#${String(n)}`).join(', ')}`,
        );
      },
      onEvent: (n, at) => {
        add(`t=${String(at)} ms  socket event #${String(n)} arrives`);
      },
      onSnapshot: (at) => {
        add(`t=${String(at)} ms  snapshot arrives (full state, not batched)`);
      },
    }),
  );

  useEffect(() => {
    const stop = lab.client.onStatusChange(setStatus);
    return () => {
      stop();
      // Cleanup: cancels the pending timer and drops waiting items.
      lab.dispose();
    };
  }, [lab]);

  const refresh = () => {
    setNow(lab.now());
    setWaiting(lab.size());
  };

  const advance = (ms: number) => {
    add(`--- advance ${String(ms)} ms`);
    lab.advance(ms);
    refresh();
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Fake clock (ms)" value={now} />
        <Stat label="Waiting in batch" value={waiting} />
        <Stat label="Flushes" value={flushes} />
        <Stat label="Connection" value={status} />
      </div>

      <Toolbar label="Fake socket">
        <Button
          size="sm"
          onClick={() => {
            lab.client.emit(TOPIC, { type: 'purchase' });
            refresh();
          }}
        >
          Emit 1 event
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            for (let i = 0; i < 4; i++) lab.client.emit(TOPIC, { type: 'view' });
            refresh();
          }}
        >
          Emit burst of 4
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            lab.client.emitSnapshot(TOPIC, { total: 42 });
          }}
        >
          emitSnapshot
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            lab.client.setStatus(lab.client.getStatus() === 'open' ? 'reconnecting' : 'open');
          }}
        >
          setStatus (toggle)
        </Button>
      </Toolbar>

      <Toolbar label="Fake time">
        <Button
          size="sm"
          onClick={() => {
            advance(100);
          }}
        >
          Advance 100 ms
        </Button>
        <Button
          size="sm"
          onClick={() => {
            advance(250);
          }}
        >
          Advance 250 ms
        </Button>
        <Badge tone="outline">Time moves only when you press a button</Badge>
      </Toolbar>

      <LogView label="What happened (newest last)" lines={log} empty="Emit an event, then advance time." />
    </div>
  );
}

function Demo() {
  const [wait, setWait] = useState<'100' | '200' | '500'>('200');
  const [size, setSize] = useState<'3' | '5' | '500'>('500');
  const [run, setRun] = useState(0);

  return (
    <DemoFrame
      title="Fake socket and fake clock"
      instructions="Emit one event, advance 100 ms, then 250 ms. Next try a burst of 4 with maxSize 3: it flushes at once, without any time passing."
    >
      <Toolbar label="Batcher options">
        <div className="grid gap-1">
          <Label htmlFor="sockets-wait">Wait window</Label>
          <Select<'100' | '200' | '500'>
            id="sockets-wait"
            aria-label="Wait window"
            options={WAIT_OPTIONS}
            value={wait}
            onValueChange={(v) => {
              setWait(v);
              setRun((n) => n + 1);
            }}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="sockets-size">Max batch size</Label>
          <Select<'3' | '5' | '500'>
            id="sockets-size"
            aria-label="Max batch size"
            options={SIZE_OPTIONS}
            value={size}
            onValueChange={(v) => {
              setSize(v);
              setRun((n) => n + 1);
            }}
          />
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setRun((n) => n + 1);
          }}
        >
          Reset
        </Button>
      </Toolbar>
      {/* WHY key: a new key throws the old lab away (cleanup runs) and builds a fresh one with the new options. */}
      <BatcherLab key={run} maxWaitMs={Number(wait)} maxSize={Number(size)} />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        Real-time code has two hard parts for tests: <strong>time</strong> (timers, debounce, batching) and the{' '}
        <strong>socket</strong> (messages you do not control). A test that waits for real time is slow. A test that
        opens a real socket is flaky. The fix is the same for both: depend on something you can replace.
      </p>
      <h3>Control time</h3>
      <ul>
        <li>
          <strong>Inject a scheduler.</strong> <code>createBatcher</code> takes a <code>scheduler</code>. In the app the
          live dashboard passes <code>animationFrameScheduler</code> (a timer, then the next animation frame). In domain
          tests, <code>createManualScheduler</code> only moves when you call <code>advance(ms)</code>. This is what the
          demo uses. The live dashboard pipeline test passes <code>timeoutScheduler</code> and uses fake timers instead.
        </li>
        <li>
          <strong>Fake timers.</strong> When code calls <code>setTimeout</code> directly, use{' '}
          <code>vi.useFakeTimers()</code> and <code>vi.advanceTimersByTime(ms)</code>. Always restore with{' '}
          <code>vi.useRealTimers()</code> in <code>afterEach</code>.
        </li>
      </ul>
      <CodeBlock
        title="batching.test.ts (shortened)"
        code={`const scheduler = createManualScheduler();
const onFlush = vi.fn();
const b = createBatcher({ onFlush, scheduler, maxWaitMs: 100 });
b.push(1);
b.push(2);
scheduler.advance(99);
expect(onFlush).not.toHaveBeenCalled(); // still waiting
scheduler.advance(1);
expect(onFlush).toHaveBeenCalledWith([1, 2]);`}
      />
      <h3>Control the socket</h3>
      <p>
        Features depend on the <code>RealtimeClient</code> interface. In tests, <code>FakeRealtimeClient</code> replaces
        it. <code>emit(topic, payload)</code> sends an event with the next sequence number, <code>emitSnapshot</code>{' '}
        sends full state, and <code>setStatus</code> simulates the connection going up or down. The real client has its
        own tests with a fake socket.
      </p>
      <h3>Wait for the UI, not for time</h3>
      <ul>
        <li>
          <code>await screen.findByText(...)</code> retries until the element shows up. Prefer it.
        </li>
        <li>
          <code>await waitFor(() =&gt; expect(...))</code> retries an assertion. Keep the callback small, with one
          assertion.
        </li>
        <li>
          PITFALL: never write <code>await sleep(500)</code>. It is either too short (flaky) or too long (slow).
        </li>
      </ul>
      <Compare
        beforeNote="Waits real time. It is slow, and it can still fail on a slow machine."
        before={`push(event);
await new Promise((r) => setTimeout(r, 300));
expect(store.getState().events).toHaveLength(1);`}
        afterNote="The test decides when time passes. It is instant and always the same."
        after={`const scheduler = createManualScheduler();
const batcher = createBatcher({ scheduler, onFlush });
batcher.push(event);
scheduler.advance(250);
expect(onFlush).toHaveBeenCalledTimes(1);`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'testing/async-and-sockets',
  track: 'testing',
  title: 'Testing async code and sockets',
  summary:
    'findBy and waitFor, fake timers, an injected scheduler and a fake realtime client: control time and messages.',
  sayIt: 'Inject time and the socket, then the test decides when time passes and what arrives.',
  order: 40,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/batching/batching.test.ts',
      note: 'createManualScheduler plus advance: flush after the wait window or at maxSize.',
    },
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.test.ts',
      note: 'The real client tested with a fake socket and fake timers.',
    },
    {
      path: 'apps/portal/src/shared/test/fake-realtime-client.ts',
      note: 'FakeRealtimeClient: emit, emitSnapshot, setStatus.',
    },
    { path: 'packages/domain/src/batching/scheduler.ts', note: 'The Scheduler interface and the manual scheduler.' },
    {
      path: 'apps/portal/src/features/live-dashboard/__tests__/live-pipeline.test.ts',
      note: 'A feature test: FakeRealtimeClient, timeoutScheduler and vi.useFakeTimers together.',
    },
  ],
  questions: [
    {
      q: 'How do you test code that uses setTimeout or debounce?',
      a: 'I use fake timers. In Vitest I call vi.useFakeTimers, run the action, then call vi.advanceTimersByTime with the delay. The test is instant and always gives the same result. I restore real timers after each test. If I design the code myself, I inject a scheduler instead, so I do not need to patch globals.',
      pocket: 'vi.useFakeTimers and advanceTimersByTime, or inject a scheduler.',
    },
    {
      q: 'What is the difference between findBy and waitFor?',
      a: 'findBy is getBy plus waiting. It returns the element when it appears. waitFor repeats a callback until it stops throwing, so it fits assertions that are not about finding one element. I prefer findBy when I wait for an element, because it is shorter and the error is clearer. I keep waitFor callbacks to one assertion and never put side effects inside them.',
      pocket: 'findBy waits for an element; waitFor retries an assertion.',
    },
    {
      q: 'How do you test a component that listens to a WebSocket?',
      a: 'I do not open a socket. The component depends on a RealtimeClient interface, so the test passes a FakeRealtimeClient. The test calls emit to send events, emitSnapshot to send full state and setStatus to simulate a disconnect. This makes the test fast and deterministic. A separate test covers the real client with a fake socket.',
      pocket: 'Depend on an interface; drive a fake with emit and setStatus.',
    },
    {
      q: 'Why is await sleep(500) a bad idea in a test?',
      a: 'It guesses how long something takes. If the guess is too short, the test is flaky on a slow machine. If it is too long, every run is slow. Instead I wait for the thing I care about: findBy for the UI, or fake timers for time. Then the test takes only as long as needed.',
      pocket: 'Wait for a condition or fake the clock; never guess a delay.',
    },
  ],
});

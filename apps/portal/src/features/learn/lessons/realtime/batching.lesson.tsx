/**
 * WHAT   Lesson: batching real-time messages with `createBatcher`, a ring buffer and an animation-frame scheduler.
 * WHY    A socket can send hundreds of messages per second. One `setState` per message means hundreds
 *        of renders per second, and the screen can only show about 60 frames.
 * TOPIC  Real-time: batching; `requestAnimationFrame`; ring buffer; render counting.
 * HOW    The demo makes N messages per second. "Naive mode" renders once per message. The default mode
 *        pushes each message into the real `createBatcher` (flushed on an animation frame) and into a
 *        `RingBuffer` with a fixed size. A RenderCounter shows messages versus renders.
 * TRADE-OFF  Batching adds a little delay (here at most 100 ms) and drops nothing, but the ring buffer
 *        forgets old items on purpose. Both are fine for a chart that shows the last minute.
 * SAY IT "Never set state per message; buffer, flush once per frame, and keep only a fixed window."
 * SEE    packages/domain/src/batching/batcher.ts, apps/portal/src/shared/realtime/schedulers.ts, learn/realtime/transports
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { createBatcher, RingBuffer } from '@atlas/domain';
import { Badge, Button, Label, Switch } from '@atlas/ui';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { animationFrameScheduler } from '@/shared/realtime/schedulers.ts';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, RenderCounter, Stat, Toolbar } from '../../components/index.ts';

interface DemoMessage {
  readonly id: number;
}

/** Items kept in the ring buffer. The list on screen shows the newest few. */
const BUFFER_CAPACITY = 50;
const VISIBLE_ROWS = 6;
/** The longest an item waits in the batcher. */
const MAX_WAIT_MS = 100;

/**
 * Plain counters that live OUTSIDE React state.
 * WHY: if counting a message changed React state, the counter itself would cause a render per
 * message and the demo would measure itself. Mutating a class is invisible to React.
 */
class Counters {
  messages = 0;
  flushes = 0;
  bufferSize = 0;
  waiting = 0;
  reset(): void {
    this.messages = 0;
    this.flushes = 0;
    this.bufferSize = 0;
    this.waiting = 0;
  }
}

interface CounterView {
  readonly messages: number;
  readonly flushes: number;
  readonly bufferSize: number;
  readonly waiting: number;
}

function readCounters(c: Counters): CounterView {
  return { messages: c.messages, flushes: c.flushes, bufferSize: c.bufferSize, waiting: c.waiting };
}

interface ReceiverProps {
  readonly rate: number;
  readonly naive: boolean;
  readonly running: boolean;
  readonly counters: Counters;
  readonly ring: RingBuffer<DemoMessage>;
}

/**
 * The "dashboard": it owns the one piece of React state that the messages change.
 * Its RenderCounter counts how often this component is committed.
 */
function Receiver({ rate, naive, running, counters, ring }: ReceiverProps) {
  // The state is only a "version" number plus the rows to show. It changes when data lands.
  const [view, setView] = useState<readonly DemoMessage[]>([]);

  useEffect(() => {
    if (!running) return;
    let nextId = counters.messages + 1;

    const show = () => {
      counters.bufferSize = ring.size;
      setView(ring.last(VISIBLE_ROWS));
    };

    // Batched path: the REAL batcher. It flushes on the next animation frame after maxWaitMs.
    const batcher = createBatcher<DemoMessage>({
      scheduler: animationFrameScheduler,
      maxWaitMs: MAX_WAIT_MS,
      onFlush: (items) => {
        ring.pushMany(items);
        counters.flushes++;
        show();
      },
    });

    // Make messages at `rate` per second. A short timer makes fractions of messages, so 7 per second works too.
    let carry = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      carry += ((now - last) / 1000) * rate;
      last = now;
      const count = Math.floor(carry);
      carry -= count;
      for (let i = 0; i < count; i++) {
        const message: DemoMessage = { id: nextId++ };
        counters.messages++;
        if (naive) {
          // Naive: render for EVERY message.
          ring.push(message);
          counters.flushes++;
          // WHY flushSync: React 18+ merges setState calls made in the same task. A real socket
          // delivers each message in its own task, so a render can happen between messages.
          // flushSync forces the worst case (one render per message), like the live dashboard's naive mode.
          flushSync(show);
        } else {
          batcher.push(message);
        }
      }
      counters.waiting = batcher.size();
    }, 16);

    // WHY cleanup: stop the timer and drop the batcher's pending timer. Otherwise it would call
    // setState on an unmounted component (and keep the page busy) after the reader leaves.
    return () => {
      clearInterval(timer);
      batcher.dispose();
    };
  }, [running, rate, naive, counters, ring]);

  return (
    <div className="grid gap-2 rounded-md border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Dashboard (newest {VISIBLE_ROWS} rows)</span>
        <RenderCounter label="Dashboard renders" />
      </div>
      <ol aria-label="Latest messages" className="font-mono text-xs">
        {view.length === 0 ? <li className="list-none text-muted-foreground">No data yet. Press Start.</li> : null}
        {view.map((m) => (
          <li key={m.id} className="list-none">
            message #{m.id}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Reads the plain counters a few times per second and shows them. */
function StatsPanel({ counters }: { counters: Counters }) {
  const [snap, setSnap] = useState<CounterView>(readCounters(counters));
  useEffect(() => {
    // A 200 ms sample: the panel itself must not render once per message.
    const timer = setInterval(() => {
      setSnap(readCounters(counters));
    }, 200);
    return () => {
      clearInterval(timer);
    };
  }, [counters]);
  const perRender = snap.flushes === 0 ? null : (snap.messages / snap.flushes).toFixed(1);
  return (
    <div className="flex flex-wrap gap-2" aria-live="polite">
      <Stat label="Messages received" value={snap.messages} />
      <Stat label="State updates (renders)" value={snap.flushes} />
      <Stat label="Messages per update" value={perRender ?? 'none yet'} />
      <Stat label="Ring buffer size" value={`${snap.bufferSize} / ${BUFFER_CAPACITY}`} />
      <Stat label="Waiting in batcher" value={snap.waiting} />
    </div>
  );
}

function Demo() {
  const [rate, setRate] = useState(100);
  const [naive, setNaive] = useState(false);
  const [running, setRunning] = useState(false);
  const [counters] = useState(() => new Counters());
  const [ring] = useState(() => new RingBuffer<DemoMessage>(BUFFER_CAPACITY));
  // Bumping this key remounts the Receiver, which also resets its RenderCounter.
  const [session, setSession] = useState(0);

  const reset = () => {
    setRunning(false);
    counters.reset();
    ring.clear();
    setSession(session + 1);
  };

  return (
    <DemoFrame
      title="Messages versus renders (simulated stream)"
      instructions="Start at 100 messages per second. Compare the render counter with naive mode on and off."
    >
      <div className="grid gap-1">
        <Label htmlFor="batching-rate">
          Events per second: <output htmlFor="batching-rate">{rate}</output>
        </Label>
        <input
          id="batching-rate"
          type="range"
          min={1}
          max={500}
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
        />
      </div>

      <div className="flex items-center gap-2">
        <Switch id="batching-naive" checked={naive} onCheckedChange={setNaive} />
        <Label htmlFor="batching-naive">Naive mode: one setState (one render) per message</Label>
        <Badge tone={naive ? 'danger' : 'success'}>{naive ? 'Naive' : 'Batched (createBatcher + rAF)'}</Badge>
      </div>

      <Toolbar label="Run controls">
        <Button
          size="sm"
          onClick={() => {
            setRunning(!running);
          }}
        >
          {running ? 'Stop' : 'Start'}
        </Button>
        <Button size="sm" variant="outline" onClick={reset}>
          Reset counters
        </Button>
      </Toolbar>

      <StatsPanel counters={counters} />
      <Receiver key={session} rate={rate} naive={naive} running={running} counters={counters} ring={ring} />
      <p className="text-xs text-muted-foreground">
        The numbers are counted live in this demo. Naive mode at a high rate can make the page feel slow: that is the
        lesson. Stop the run when you have seen enough.
      </p>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A screen shows about 60 frames per second, and React cannot show more than one state per frame. If a socket
        sends 300 messages per second and you call <code>setState</code> for each one, you ask for hundreds of renders
        the user can never see. The page gets slow, and the chart lags behind the data.
      </p>
      <h3>The three parts</h3>
      <ul>
        <li>
          <strong>Batcher</strong> (<code>createBatcher</code>): collects messages and gives them out in groups. It
          flushes when it holds <code>maxSize</code> items or when <code>maxWaitMs</code> has passed since the first
          one.
        </li>
        <li>
          <strong>Scheduler</strong> (<code>animationFrameScheduler</code>): says WHEN to flush. It waits for the next
          animation frame, so there is at most one update per painted frame. The domain package only knows the{' '}
          <code>Scheduler</code> interface, so tests can use a manual one.
        </li>
        <li>
          <strong>Ring buffer</strong> (<code>RingBuffer</code>): keeps only the last N items in a fixed array. Push is
          O(1) and memory never grows. Calling <code>array.shift()</code> on every message would be O(n).
        </li>
      </ul>
      <h3>How Atlas uses it</h3>
      <p>
        <code>connectLivePipeline</code> in the live dashboard subscribes to the socket, parses each payload with zod,
        and pushes each event into a batcher (<code>animationFrameScheduler</code>, <code>maxWaitMs</code> 16,{' '}
        <code>maxSize</code> 1,000). Each flush calls <code>addMany</code> on a Zustand store once. The store updates a
        ring buffer of the last 1,000 events and per-second counts in place, then bumps one <code>version</code> number.
        The line chart reads the last 60 seconds of counts and draws them with ECharts.
      </p>
      <p>
        The dashboard also has a naive mode that calls <code>flushSync</code> for every message, and a performance meter
        (frames per second, long frames, renders) so you can compare the two modes with real numbers. When the tab is
        hidden, the store is &quot;held&quot;: data keeps flowing in, but views do not redraw until you return.
      </p>
      <h3>Pitfalls</h3>
      <ul>
        <li>
          Hidden tabs pause <code>requestAnimationFrame</code>. The backlog then flushes when the tab returns. A big
          backlog can freeze the page for a moment, so decide what to do with it (drop, or flush in slices). Atlas caps
          a batch with <code>maxSize</code>, so a hidden tab still flushes every 1,000 events and memory stays bounded.
        </li>
        <li>
          Do not count messages in React state. Count them in plain variables, or the counter causes the renders you
          want to avoid.
        </li>
        <li>React 18 already merges setState calls in one task. It does NOT help when each message is its own task.</li>
      </ul>
      <Compare
        beforeNote="One render per message. At 300 messages per second, the page does 300 renders per second."
        before={`socket.onmessage = (m) => {
  setEvents((prev) => [...prev.slice(-49), parse(m)]); // copy + render, every time
};`}
        afterNote="One update per frame, a fixed-size buffer, and cleanup on unmount."
        after={`const batcher = createBatcher({
  scheduler: animationFrameScheduler,
  onFlush: (events) => store.getState().addMany(events),
});
const stop = realtime.subscribe('events', { onEvent: (e) => batcher.push(e) });
// cleanup: stop(); batcher.dispose();`}
      />
      <CodeBlock
        title="RingBuffer: O(1) push, hard memory limit"
        code={`const ring = new RingBuffer<Event>(600); // about 60 s at 10 events per second
ring.pushMany(batch);                    // oldest items are overwritten
const recent = ring.last(60);            // oldest first`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'realtime/batching',
  track: 'realtime',
  title: 'Batching messages: one render per frame',
  summary:
    'Turn hundreds of socket messages per second into one state update per animation frame, with a fixed-size ring buffer.',
  sayIt: 'Never set state per message; buffer, flush once per frame, and keep only a fixed window.',
  order: 20,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/domain/src/batching/batcher.ts', note: 'createBatcher: flush by size or by wait time.' },
    {
      path: 'packages/domain/src/batching/ring-buffer.ts',
      note: 'RingBuffer: fixed size, O(1) push, version counter.',
    },
    { path: 'apps/portal/src/shared/realtime/schedulers.ts', note: 'animationFrameScheduler and timeoutScheduler.' },
    {
      path: 'apps/portal/src/features/live-dashboard/live-pipeline.ts',
      note: 'Socket -> parse -> batcher -> store, plus the naive mode for comparison.',
    },
    {
      path: 'apps/portal/src/features/live-dashboard/store.ts',
      note: 'The store that receives each flushed batch: ring buffer, version number, hold flags.',
    },
    {
      path: 'apps/portal/src/shared/perf/perf-meter.ts',
      note: 'The meter that measures FPS, long frames and renders in both modes.',
    },
  ],
  questions: [
    {
      q: 'A socket sends 300 messages per second. How do you keep React fast?',
      a: 'I never call setState once per message. I push messages into a batcher and flush it on the next animation frame, so there is at most one store update per frame. I keep the data in a fixed-size ring buffer so memory does not grow. Then components select only the slice they need. The user sees the same data, but React renders about 60 times per second at most.',
      pocket: 'Buffer the messages, flush once per animation frame, store a fixed window.',
    },
    {
      q: 'Why use requestAnimationFrame and not a plain setTimeout?',
      a: 'A frame is the most often the screen can change, so a render faster than that is wasted. rAF is aligned with the paint, and the browser pauses it in hidden tabs, which saves battery. A setTimeout can fire several times between two frames. The price is that data piles up while the tab is hidden, so I must handle a big backlog on return.',
      pocket: 'rAF matches the paint rate; the cost is a pause in hidden tabs.',
    },
    {
      q: 'What is a ring buffer and why use it here?',
      a: 'It is an array of fixed size with a start index. When it is full, a new item overwrites the oldest one. Push is O(1) and memory is bounded. A chart of the last minute does not need older points, so losing them is fine. A normal array with shift or slice would copy data on every message.',
      pocket: 'Fixed-size array that overwrites the oldest item; O(1) and bounded.',
    },
    {
      q: 'Does React 18 automatic batching solve this?',
      a: 'Only in part. React merges setState calls that happen in the same task or event. A real WebSocket delivers each message in its own task, so each one can still cause a render. An explicit batcher groups messages across tasks and ties the flush to the frame. It also lets me bound latency with maxWaitMs and size.',
      pocket: 'Automatic batching works inside one task; sockets deliver one message per task.',
    },
  ],
});

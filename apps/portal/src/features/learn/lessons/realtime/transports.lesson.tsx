/**
 * WHAT   Lesson: real-time transports. Polling, long polling, SSE and WebSocket compared.
 * WHY    "How would you push live data to a browser?" is a very common interview question,
 *        and Atlas has to pick one for its live dashboard.
 * TOPIC  Real-time: polling vs Server-Sent Events vs WebSocket; latency, cost and direction.
 * HOW    The demo has a simulated server that makes an update at random times. You choose how the
 *        client hears about it: ask on a timer (polling), or let the server push it (SSE-like and
 *        WebSocket-like). The demo counts requests, empty answers and the delay of each update.
 *        Nothing here uses the network: the server and the "network" are timers (simulated).
 * TRADE-OFF  Polling is simplest but wastes requests and adds delay. A WebSocket is the most
 *        flexible, but needs a stateful server, heartbeats and reconnect logic.
 * SAY IT "Polling asks, SSE listens, WebSocket talks both ways; I pick the simplest one that fits the direction and rate of the data."
 * SEE    apps/portal/src/shared/realtime/realtime-client.ts, learn/realtime/reconnect
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label } from '@atlas/ui';
import { useEffect, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

type Mode = 'polling' | 'sse' | 'websocket';

interface TransportStats {
  /** HTTP requests made (polling: every poll and every send; push modes: the one open connection plus any POST). */
  readonly requests: number;
  /** Polls that came back with nothing new. */
  readonly empty: number;
  /** Updates the server made. */
  readonly produced: number;
  /** Updates the client received. */
  readonly delivered: number;
  /** Sum of (received time - made time), in ms. */
  readonly totalDelayMs: number;
  /** Messages the client sent over the open WebSocket. */
  readonly socketSends: number;
}

const MODES: readonly { readonly value: Mode; readonly label: string; readonly note: string }[] = [
  { value: 'polling', label: 'Polling', note: 'The client asks again and again on a timer.' },
  {
    value: 'sse',
    label: 'SSE-like push',
    note: 'One open HTTP stream. The server pushes; the client cannot send on it.',
  },
  { value: 'websocket', label: 'WebSocket-like push', note: 'One open socket. Both sides can send at any time.' },
];

/** Start values for a run. Push modes already hold one long-lived connection, which counts as one request. */
function freshStats(mode: Mode): TransportStats {
  return { requests: mode === 'polling' ? 0 : 1, empty: 0, produced: 0, delivered: 0, totalDelayMs: 0, socketSends: 0 };
}

/** Average delay of the updates received so far, or null when none arrived yet. */
function averageDelay(stats: TransportStats): number | null {
  return stats.delivered === 0 ? null : Math.round(stats.totalDelayMs / stats.delivered);
}

function Demo() {
  const [mode, setMode] = useState<Mode>('polling');
  const [intervalMs, setIntervalMs] = useState(1000);
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState<TransportStats>(freshStats('polling'));

  useEffect(() => {
    if (!running) return;
    // The updates the server made that a polling client has not asked for yet (their creation times).
    const waiting: number[] = [];
    let producerTimer: ReturnType<typeof setTimeout> | undefined;

    // WHY a chain of setTimeout and not setInterval: the server makes updates at RANDOM times.
    const scheduleNext = () => {
      producerTimer = setTimeout(
        () => {
          const madeAt = performance.now();
          if (mode === 'polling') {
            // Polling: the update waits on the server until the next poll arrives.
            waiting.push(madeAt);
            setStats((s) => ({ ...s, produced: s.produced + 1 }));
          } else {
            // Push: the server sends at once. No network time is added, so the delay is about 0 ms.
            const delay = performance.now() - madeAt;
            setStats((s) => ({
              ...s,
              produced: s.produced + 1,
              delivered: s.delivered + 1,
              totalDelayMs: s.totalDelayMs + delay,
            }));
          }
          scheduleNext();
        },
        400 + Math.random() * 2000,
      );
    };
    scheduleNext();

    // Only polling has a timer on the client side.
    const pollTimer =
      mode === 'polling'
        ? setInterval(() => {
            const now = performance.now();
            const batch = waiting.splice(0);
            const totalDelay = batch.reduce((sum, madeAt) => sum + (now - madeAt), 0);
            setStats((s) => ({
              ...s,
              requests: s.requests + 1,
              empty: s.empty + (batch.length === 0 ? 1 : 0),
              delivered: s.delivered + batch.length,
              totalDelayMs: s.totalDelayMs + totalDelay,
            }));
          }, intervalMs)
        : undefined;

    // PITFALL: forgetting these two lines leaves a "server" running after the lesson page closes.
    return () => {
      clearTimeout(producerTimer);
      if (pollTimer !== undefined) clearInterval(pollTimer);
    };
  }, [running, mode, intervalMs]);

  const changeMode = (next: Mode) => {
    setMode(next);
    setStats(freshStats(next));
  };

  const avg = averageDelay(stats);
  const active = MODES.find((m) => m.value === mode);

  return (
    <DemoFrame
      title="Three ways to hear about an update (simulated)"
      instructions="Start the run, then try a slow poll interval and a fast one. Switch to push and compare the counters."
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Transport</legend>
        {MODES.map((m) => (
          <div key={m.value} className="flex items-center gap-2">
            <input
              type="radio"
              name="transport-mode"
              id={`transport-${m.value}`}
              checked={mode === m.value}
              onChange={() => changeMode(m.value)}
            />
            <Label htmlFor={`transport-${m.value}`}>{m.label}</Label>
          </div>
        ))}
        {active ? <p className="text-xs text-muted-foreground">{active.note}</p> : null}
      </fieldset>

      <div className="grid gap-1">
        <Label htmlFor="transport-interval">
          Poll interval: <output htmlFor="transport-interval">{intervalMs} ms</output>
        </Label>
        <input
          id="transport-interval"
          type="range"
          min={200}
          max={3000}
          step={100}
          value={intervalMs}
          disabled={mode !== 'polling'}
          onChange={(e) => {
            setIntervalMs(Number(e.target.value));
            setStats(freshStats(mode));
          }}
        />
        {mode !== 'polling' ? (
          <span className="text-xs text-muted-foreground">Only polling has an interval. Push modes need no timer.</span>
        ) : null}
      </div>

      <Toolbar label="Run controls">
        <Button
          size="sm"
          onClick={() => {
            // Fresh counters on every start, so two runs are easy to compare.
            if (!running) setStats(freshStats(mode));
            setRunning(!running);
          }}
        >
          {running ? 'Stop' : 'Start'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!running}
          onClick={() =>
            // WHY the two branches: on a WebSocket the client can send on the open socket. SSE and
            // polling cannot, so the client opens a separate HTTP request (a POST) for every message.
            setStats((s) =>
              mode === 'websocket' ? { ...s, socketSends: s.socketSends + 1 } : { ...s, requests: s.requests + 1 },
            )
          }
        >
          Send a message to the server
        </Button>
        <Badge tone={running ? 'success' : 'neutral'}>{running ? 'Running' : 'Stopped'}</Badge>
      </Toolbar>

      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Updates made (server)" value={stats.produced} />
        <Stat label="Updates received" value={stats.delivered} />
        <Stat label="HTTP requests" value={stats.requests} {...(mode === 'polling' ? { tone: 'bad' as const } : {})} />
        <Stat label="Empty answers" value={stats.empty} {...(stats.empty > 0 ? { tone: 'bad' as const } : {})} />
        <Stat label="Average delay (simulated)" value={avg === null ? 'none yet' : `${avg} ms`} />
        <Stat label="Sent on the socket" value={stats.socketSends} />
      </div>
      <p className="text-xs text-muted-foreground">
        Delay = time between the server making an update and the client receiving it. The push modes add no network time
        here, so they show about 0 ms. A real network adds some milliseconds to every mode.
      </p>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A browser cannot receive a message from a server unless it has an open request. There are four common ways to
        arrange that. They differ in <strong>who starts the message</strong>,{' '}
        <strong>how many requests they cost</strong> and <strong>how late the data is</strong>.
      </p>
      <h3>The four options</h3>
      <ul>
        <li>
          <strong>Polling</strong>: <code>setInterval</code> plus <code>fetch</code>. Very simple and works everywhere.
          Most answers are empty, and an update can wait for a whole interval.
        </li>
        <li>
          <strong>Long polling</strong>: the client asks, and the server holds the request open until it has data (or a
          timeout). Delay is low, but each update costs a full request and a new one must start straight after.
        </li>
        <li>
          <strong>SSE (Server-Sent Events)</strong>: one HTTP response that never ends. The server pushes text events.
          It is server to client only, reconnects by itself, and works with normal HTTP infrastructure.
        </li>
        <li>
          <strong>WebSocket</strong>: after an HTTP upgrade, one two-way connection. Either side can send at any time.
          You must handle reconnect, heartbeats and message order yourself.
        </li>
      </ul>
      <h3>When to pick which</h3>
      <ul>
        <li>Data changes rarely, or seconds of delay are fine: polling (or just refetch on focus).</li>
        <li>Server to client only, such as a live feed, progress or notifications: SSE.</li>
        <li>The client also sends often, or you need low delay both ways, such as chat or collaboration: WebSocket.</li>
        <li>Behind a proxy that breaks sockets: long polling is the fallback.</li>
      </ul>
      <h3>What Atlas does</h3>
      <p>
        Atlas uses <strong>one WebSocket</strong> for the whole app. The client is <code>WebSocketRealtimeClient</code>.
        In the browser the server is fake: MSW intercepts the socket and the <code>simulator</code> makes the events.
        The client sends <code>subscribe</code>, <code>snapshot</code> and <code>ping</code> messages, so two-way
        messages are really used. The dashboard events are one-way, so SSE would also have worked; the socket was chosen
        because of the snapshot requests and heartbeats.
      </p>
      <Compare
        beforeNote="Polling: the update waits until the next tick, and most requests find nothing."
        before={`setInterval(async () => {
  const res = await fetch('/api/events?since=' + lastId);
  const events = await res.json(); // often []
  if (events.length) setEvents(events);
}, 1000);`}
        afterNote="WebSocket: the server pushes the moment an event exists. One connection, no empty answers."
        after={`const stop = realtime.subscribe('events', {
  onEvent: (event) => batcher.push(event),
});
// on unmount: stop();`}
      />
      <CodeBlock
        title="SSE in the browser (for comparison): one-way, reconnects by itself"
        code={`const source = new EventSource('/api/stream');
source.onmessage = (e) => handle(JSON.parse(e.data));
// source.close() when the component unmounts`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'realtime/transports',
  track: 'realtime',
  title: 'Transports: polling, SSE and WebSocket',
  summary:
    'Compare polling, long polling, SSE and WebSocket by request count, delay and direction, and see why Atlas uses one WebSocket.',
  sayIt:
    'Polling asks, SSE listens, WebSocket talks both ways; I pick the simplest one that fits the direction and rate of the data.',
  order: 10,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'The one WebSocket client: subscribe, snapshot and ping messages.',
    },
    {
      path: 'packages/mock-server/src/realtime/handlers.ts',
      note: 'MSW handler that plays the WebSocket server in the browser.',
    },
    { path: 'packages/mock-server/src/realtime/simulator.ts', note: 'Makes the fake events the dashboard receives.' },
  ],
  questions: [
    {
      q: 'WebSocket, SSE or polling: how do you choose?',
      a: 'First I look at the direction of the data. If only the server sends, SSE is simple and reconnects by itself. If both sides send often, or I need low delay both ways, I use a WebSocket. If the data changes rarely or a few seconds of delay is fine, polling is the cheapest to build and run. I also check the infrastructure, because some proxies and load balancers handle long connections badly.',
      pocket: 'One-way push: SSE. Two-way and fast: WebSocket. Slow or rare: polling.',
    },
    {
      q: 'What is wrong with polling every second?',
      a: 'Most requests come back empty, so you spend bandwidth and server work for nothing. An update can still wait up to one full interval, so the average delay is half the interval. If you make the interval shorter, the cost grows and the delay only shrinks a little. With many users, the requests add up to a lot of load.',
      pocket: 'Many empty requests, and delay of up to one interval.',
    },
    {
      q: 'What is long polling and when would you use it?',
      a: 'The client sends a request and the server keeps it open until there is data or a timeout. Then the client sends the next request at once. It gives low delay with plain HTTP, so it works through almost any proxy. The cost is one full request per update. I would use it as a fallback when sockets and SSE are blocked.',
      pocket: 'Hold the request open until data exists; a fallback for blocked sockets.',
    },
    {
      q: 'Why can SSE not replace a WebSocket in Atlas?',
      a: 'SSE only sends from server to client. Atlas also sends subscribe, unsubscribe, snapshot and ping messages from the client. With SSE each of these would be a separate HTTP request. It could work, but a single socket keeps one connection and one place for reconnect and heartbeat logic.',
      pocket: 'The client also sends messages, so one two-way socket is simpler.',
    },
  ],
});

/**
 * WHAT   Lesson: reconnecting a real-time connection with a state machine, exponential backoff and jitter.
 * WHY    Connections drop: Wi-Fi changes, servers restart, laptops sleep. A bad retry loop either
 *        gives up too soon or hammers a server that is trying to recover.
 * TOPIC  Real-time: reconnect, exponential backoff with jitter, heartbeat, state machine, resync.
 * HOW    The demo uses the REAL `transition` and `backoffDelay` from `connection-machine.ts`.
 *        You drop the connection or switch the server off, and you see every state change and every
 *        retry delay. Delays are shown in real milliseconds; the demo only waits one tenth of that.
 *        A second panel runs many simulated clients with jitter on and off.
 * TRADE-OFF  Longer backoff protects the server but makes users wait longer to see live data again.
 *        Jitter costs nothing, but it makes each single delay less predictable.
 * SAY IT "Retry with exponential backoff plus jitter, and after any reconnect re-subscribe and ask for a snapshot."
 * SEE    apps/portal/src/shared/realtime/connection-machine.ts, apps/portal/src/shared/realtime/realtime-client.ts, learn/realtime/ordering-and-gaps
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Switch } from '@atlas/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  backoffDelay,
  CONNECTION_STATUSES,
  transition,
  type ConnectionEvent,
  type ConnectionStatus,
} from '@/shared/realtime/connection-machine.ts';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

/** The same numbers the real client uses by default. */
const BACKOFF = { baseMs: 500, maxMs: 15_000 } as const;
const HEARTBEAT = { intervalMs: 15_000, timeoutMs: 5_000 } as const;
/** The demo waits real delay divided by this number, so a 15 s delay takes 1.5 s. */
const SCALE = 10;
/** How long one connection try takes in the demo. */
const OPEN_MS = 300;

const EVENTS: readonly ConnectionEvent[] = ['CONNECT', 'OPENED', 'LOST', 'RETRY', 'DISCONNECT'];

interface ReconnectView {
  readonly status: ConnectionStatus;
  readonly attempt: number;
  readonly serverDown: boolean;
  readonly log: readonly string[];
}

/**
 * A tiny client that walks the real state machine with real (scaled) timers.
 * WHY an external store: timers change the status at any time; useSyncExternalStore keeps React in sync.
 */
class ReconnectSim {
  private status: ConnectionStatus = 'idle';
  private attempt = 0;
  private serverDown = false;
  private jitter = true;
  private log: string[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Set<() => void>();
  private snap: ReconnectView = this.makeView();

  private makeView(): ReconnectView {
    return { status: this.status, attempt: this.attempt, serverDown: this.serverDown, log: this.log };
  }

  private publish(): void {
    this.snap = this.makeView();
    for (const listener of this.listeners) listener();
  }

  private write(line: string): void {
    this.log = [...this.log, line].slice(-80);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): ReconnectView => this.snap;

  /** Runs one event through the REAL `transition` and logs the result, also when it is ignored. */
  private send(event: ConnectionEvent): void {
    const next = transition(this.status, event);
    if (next === this.status) {
      this.write(`${event} ignored while ${this.status}.`);
      return;
    }
    this.write(`${this.status} --${event}--> ${next}`);
    this.status = next;
  }

  private later(callback: () => void, ms: number): void {
    this.cancelTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      callback();
    }, ms);
  }

  private cancelTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private tryToOpen(): void {
    this.later(() => {
      if (this.serverDown) {
        this.write('The server does not answer.');
        this.send('LOST');
        this.scheduleReconnect();
      } else {
        this.send('OPENED');
        this.write(
          this.attempt > 0
            ? 'Back online: re-subscribe to topics + request a snapshot (we may have missed events).'
            : 'Online: subscribe to topics.',
        );
        this.attempt = 0;
      }
      this.publish();
    }, OPEN_MS);
  }

  private scheduleReconnect(): void {
    // WHY random() => 1 when jitter is off: equal jitter is exp/2 + exp/2 * random, so 1 gives the plain exponential value.
    const delay = backoffDelay(this.attempt, { ...BACKOFF, random: this.jitter ? Math.random : () => 1 });
    const wait = Math.max(50, Math.round(delay / SCALE));
    this.write(`Attempt ${this.attempt + 1}: wait ${delay} ms (demo waits ${wait} ms).`);
    this.attempt++;
    this.later(() => {
      if (this.status !== 'reconnecting') return;
      this.send('RETRY');
      this.tryToOpen();
      this.publish();
    }, wait);
  }

  setJitter(on: boolean): void {
    this.jitter = on;
  }

  connect(): void {
    this.attempt = 0;
    this.send('CONNECT');
    if (this.status === 'connecting') this.tryToOpen();
    this.publish();
  }

  disconnect(): void {
    this.cancelTimer();
    this.send('DISCONNECT');
    this.publish();
  }

  /** The socket closes (close event arrives): the client knows at once. */
  drop(): void {
    if (this.status !== 'open') return;
    this.write('The socket closes (close event).');
    this.send('LOST');
    this.scheduleReconnect();
    this.publish();
  }

  /** The cable is cut: no close event. Only the heartbeat can find out. */
  dropSilently(): void {
    if (this.status !== 'open') return;
    this.write(
      `Network cut. No close event: the socket still looks open. Heartbeat ping sent (waits ${HEARTBEAT.timeoutMs} ms for a pong).`,
    );
    this.later(
      () => {
        this.write('No pong in time: the client closes the socket itself (code 4001).');
        this.send('LOST');
        this.scheduleReconnect();
        this.publish();
      },
      Math.round(HEARTBEAT.timeoutMs / SCALE),
    );
    this.publish();
  }

  setServerDown(down: boolean): void {
    this.serverDown = down;
    this.write(down ? 'Server is now DOWN.' : 'Server is back UP.');
    if (down && this.status === 'open') this.drop();
    this.publish();
  }

  /** Clears the timer only. It does not end the sim: React Strict Mode runs cleanup and then mounts again. */
  stop(): void {
    this.cancelTimer();
  }
}

interface HerdRow {
  readonly attempt: number;
  readonly times: readonly number[];
}
interface HerdResult {
  readonly jitter: boolean;
  readonly rows: readonly HerdRow[];
  readonly crowd: number;
  readonly maxTime: number;
}

const HERD_CLIENTS = 12;
const HERD_ATTEMPTS = 4;
const CROWD_WINDOW_MS = 100;

/**
 * Many clients lose the server at the same moment. Returns the time (since the loss) of each client's retries.
 * Pure: the random function is a parameter.
 * @example simulateHerd(false, () => 0.5).crowd; // 12: with no jitter everyone retries together
 */
function simulateHerd(jitter: boolean, random: () => number): HerdResult {
  const clientTimes: number[][] = [];
  for (let c = 0; c < HERD_CLIENTS; c++) {
    let t = 0;
    const times: number[] = [];
    for (let a = 0; a < HERD_ATTEMPTS; a++) {
      t += backoffDelay(a, { ...BACKOFF, random: jitter ? random : () => 1 });
      times.push(t);
    }
    clientTimes.push(times);
  }
  const rows: HerdRow[] = [];
  let crowd = 0;
  let maxTime = 1;
  for (let a = 0; a < HERD_ATTEMPTS; a++) {
    const times = clientTimes.map((ts) => ts[a] ?? 0);
    rows.push({ attempt: a + 1, times });
    maxTime = Math.max(maxTime, ...times);
    // The biggest group of clients that retry inside the same 100 ms window.
    const buckets = new Map<number, number>();
    for (const time of times) {
      const key = Math.floor(time / CROWD_WINDOW_MS);
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    crowd = Math.max(crowd, ...buckets.values());
  }
  return { jitter, rows, crowd, maxTime };
}

function TransitionTable() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-start text-xs" aria-label="State machine transitions">
        <thead>
          <tr>
            <th className="p-1 text-start">Status</th>
            {EVENTS.map((e) => (
              <th key={e} className="p-1 text-start font-mono">
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CONNECTION_STATUSES.map((status) => (
            <tr key={status} className="border-t">
              <th scope="row" className="p-1 text-start font-mono">
                {status}
              </th>
              {EVENTS.map((e) => {
                const next = transition(status, e);
                return (
                  <td key={e} className="p-1 font-mono">
                    {next === status ? <span className="text-muted-foreground">-</span> : next}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HerdPlot({ result }: { result: HerdResult }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Clients" value={HERD_CLIENTS} />
        <Stat label="Jitter" value={result.jitter ? 'on' : 'off'} />
        <Stat
          label={`Most clients in one ${CROWD_WINDOW_MS} ms window`}
          value={result.crowd}
          tone={result.crowd > 3 ? 'bad' : 'good'}
        />
      </div>
      {result.rows.map((row) => (
        <div key={row.attempt} className="grid gap-1">
          <span className="text-xs text-muted-foreground">
            Retry {row.attempt}: from {Math.min(...row.times)} ms to {Math.max(...row.times)} ms after the drop
          </span>
          <div
            className="relative h-5 rounded bg-muted"
            role="img"
            aria-label={`Retry ${row.attempt} times of ${HERD_CLIENTS} clients`}
          >
            {row.times.map((time, i) => (
              <span
                key={i}
                className="absolute top-1 size-3 rounded-full bg-primary/60"
                style={{ insetInlineStart: `calc(${(time / result.maxTime) * 100}% - 6px)` }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Demo() {
  const [sim] = useState(() => new ReconnectSim());
  const view = useSyncExternalStore(sim.subscribe, sim.getSnapshot);
  const [jitter, setJitter] = useState(true);
  const [herd, setHerd] = useState<HerdResult | null>(null);

  // Clear the timer when the demo unmounts.
  useEffect(
    () => () => {
      sim.stop();
    },
    [sim],
  );

  const tone = view.status === 'open' ? 'success' : view.status === 'reconnecting' ? 'warning' : 'neutral';

  return (
    <DemoFrame
      title="Walk the connection state machine (simulated)"
      instructions="Press Connect, then 'Drop the connection'. Switch the server off to see the delays grow. Switch it on to see the resync."
    >
      <Toolbar label="Connection controls">
        <Button
          size="sm"
          disabled={view.status !== 'idle' && view.status !== 'closed'}
          onClick={() => {
            sim.connect();
          }}
        >
          Connect
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={view.status !== 'open'}
          onClick={() => {
            sim.drop();
          }}
        >
          Drop the connection
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={view.status !== 'open'}
          onClick={() => {
            sim.dropSilently();
          }}
        >
          Cut the network silently (half-open)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            sim.disconnect();
          }}
        >
          Disconnect
        </Button>
        <Badge tone={tone}>Status: {view.status}</Badge>
      </Toolbar>

      <div className="grid gap-2">
        <div className="flex items-center gap-2">
          <Switch
            id="reconnect-down"
            checked={view.serverDown}
            onCheckedChange={(on) => {
              sim.setServerDown(on);
            }}
          />
          <Label htmlFor="reconnect-down">Server is down</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            id="reconnect-jitter"
            checked={jitter}
            onCheckedChange={(on) => {
              setJitter(on);
              sim.setJitter(on);
            }}
          />
          <Label htmlFor="reconnect-jitter">Jitter (random part of each delay)</Label>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Failed attempts in a row" value={view.attempt} />
        <Stat label="Backoff base / cap" value={`${BACKOFF.baseMs} / ${BACKOFF.maxMs} ms`} />
      </div>
      <LogView label="What the client does (newest last)" lines={view.log} empty="Press Connect." />

      <section aria-label="Many clients" className="grid gap-2 rounded-md border bg-background p-3">
        <h4 className="text-sm font-semibold">Why jitter? Many clients, one server restart</h4>
        <p className="text-xs text-muted-foreground">
          {HERD_CLIENTS} simulated clients lose the server at the same moment. Each dot is one client&apos;s retry. With
          jitter off, all dots sit in one place: the server gets all retries at once, just when it is trying to recover.
        </p>
        <Toolbar label="Herd controls">
          <Button
            size="sm"
            onClick={() => {
              setHerd(simulateHerd(jitter, Math.random));
            }}
          >
            Simulate {HERD_CLIENTS} clients (jitter {jitter ? 'on' : 'off'})
          </Button>
        </Toolbar>
        {herd ? (
          <HerdPlot result={herd} />
        ) : (
          <p className="text-xs text-muted-foreground">Press the button to plot the retries.</p>
        )}
      </section>

      <section aria-label="State machine table" className="grid gap-1">
        <h4 className="text-sm font-semibold">The real transition table (computed by calling transition)</h4>
        <TransitionTable />
        <p className="text-xs text-muted-foreground">A dash means the event is ignored in that status.</p>
      </section>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A live connection will drop. The question is what the client does next. A good client does four things: it
        models its status as a state machine, it waits longer after each failure, it adds randomness to the wait, and it
        repairs its data after it is back.
      </p>
      <h3>1. A state machine for the status</h3>
      <p>
        Atlas has five statuses: <code>idle</code>, <code>connecting</code>, <code>open</code>,{' '}
        <code>reconnecting</code> and <code>closed</code>. The function <code>transition(status, event)</code> returns
        the next status, or the same one when the event is not allowed. Two booleans such as <code>isConnected</code>{' '}
        and <code>isRetrying</code> can be true together, which makes no sense. The table above cannot be in an
        impossible state.
      </p>
      <h3>2. Exponential backoff</h3>
      <p>
        The wait before attempt <em>n</em> is <code>base * 2^n</code>, capped at a maximum. After a failure the next try
        waits twice as long, so a long outage does not become a flood of requests.
      </p>
      <h3>3. Jitter</h3>
      <p>
        If a server restarts, thousands of clients lose the connection at the same moment. With plain backoff they all
        retry at the same moment too, again and again: a &quot;thundering herd&quot;. Atlas uses{' '}
        <strong>equal jitter</strong>: half of the delay is fixed and half is random (
        <code>exp/2 + exp/2 * random</code>
        ). The retries spread over time, and the delay is never zero.
      </p>
      <h3>4. Resync after reconnect</h3>
      <p>
        While the socket was down, events were missed. After <code>open</code> the client sends <code>subscribe</code>{' '}
        again for every topic and asks for a <code>snapshot</code>. The topic listener then replaces its data. The
        snapshot also sets the client&apos;s <code>lastSeq</code> for the topic to the snapshot&apos;s <code>seq</code>.
        This matters in Atlas, because the mock server counts <code>seq</code> per connection, so a new connection
        starts again from 1.
      </p>
      <h3>Heartbeats and half-open sockets</h3>
      <p>
        If the network disappears without a clean close (a phone leaves Wi-Fi, a NAT forgets the connection), the socket
        can look open for minutes. No close event comes. So the client sends a <code>ping</code> every{' '}
        {HEARTBEAT.intervalMs / 1000} s and expects a <code>pong</code> within {HEARTBEAT.timeoutMs / 1000} s. If none
        comes, the client closes the socket itself and the normal reconnect path starts.
      </p>
      <Compare
        beforeNote="A fixed retry: every client retries every second, forever, all at the same time."
        before={`socket.onclose = () => {
  setTimeout(connect, 1000); // same delay for everyone
};`}
        afterNote="Backoff with jitter, a state machine, and a resync after open."
        after={`const delay = backoffDelay(attempt, { baseMs: 500, maxMs: 15_000, random });
attempt++;
retryTimer = setTimeout(() => { dispatch('RETRY'); open(); }, delay);
// on open: attempt = 0; subscribe; requestSnapshot(topic)`}
      />
      <CodeBlock
        title="The Atlas UI shows the status (apps/portal/src/shell/ConnectionStatus.tsx)"
        code={`const status = useRealtimeStatus(); // useSyncExternalStore over the client
// 'open' -> Live, 'reconnecting' -> Reconnecting, 'closed' -> Offline`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'realtime/reconnect',
  track: 'realtime',
  title: 'Reconnect: state machine, backoff and jitter',
  summary:
    'Walk the real connection state machine and backoff function, and see why jitter spreads retries and why a resync follows.',
  sayIt: 'Retry with exponential backoff plus jitter, and after any reconnect re-subscribe and ask for a snapshot.',
  order: 40,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/realtime/connection-machine.ts',
      note: 'transition table and backoffDelay (equal jitter).',
    },
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'scheduleReconnect, onopen resubscribe and snapshot, heartbeat.',
    },
    { path: 'apps/portal/src/shell/ConnectionStatus.tsx', note: 'The status indicator that reads useRealtimeStatus.' },
  ],
  questions: [
    {
      q: 'How do you design reconnect logic for a WebSocket?',
      a: 'I keep the status in a state machine, so there are no impossible mixes. On an unexpected close I wait with exponential backoff and a cap, and I add jitter. When the socket opens again, I reset the attempt counter, subscribe again and request a snapshot. I also run a heartbeat to find sockets that are dead without a close event. And I show the status in the UI so users know when data may be old.',
      pocket: 'State machine, backoff with cap and jitter, resubscribe and snapshot, heartbeat.',
    },
    {
      q: 'What is jitter and why does it matter?',
      a: 'Jitter is a random part added to the retry delay. Without it, all clients that lost the server at the same moment retry at the same moments. That is a thundering herd, and it can knock a recovering server down again. With jitter the retries spread out in time. It is free to add and it makes the whole system more stable.',
      pocket: 'Random part of the delay, so clients do not retry in sync.',
    },
    {
      q: 'What is a half-open connection and how do you detect it?',
      a: 'It is a connection that one side thinks is open but is really dead, for example after the network was cut without a close message. The browser may show the socket as open for a long time. I detect it with an application heartbeat: send a ping on a timer and expect a pong. If the pong does not come in time, I close the socket and reconnect.',
      pocket: 'Looks open but is dead; find it with ping and pong timeouts.',
    },
    {
      q: 'Why use a state machine for connection status?',
      a: 'A connection has a few clear states, and only some events make sense in each one. A table of allowed transitions makes impossible states impossible, such as retrying while closed. The table is also easy to test and to show in the UI. Booleans grow into many combinations that are hard to reason about.',
      pocket: 'Only allowed transitions exist, so impossible states cannot happen.',
    },
  ],
});

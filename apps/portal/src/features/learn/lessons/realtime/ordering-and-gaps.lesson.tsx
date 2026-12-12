/**
 * WHAT   Lesson: sequence numbers, lost messages, repeated messages and snapshot resync.
 * WHY    A live connection can lose, repeat or reorder messages (and it silently loses them when it
 *        drops). If the client does not notice, the screen shows wrong data with no error.
 * TOPIC  Real-time: ordering, gap detection, idempotent handling, snapshot resync.
 * HOW    The server numbers each message of a topic: 1, 2, 3... The client keeps the last number it
 *        saw. Smaller or equal number: drop it. Bigger than last + 1: a gap, so ask for a snapshot.
 *        These are the same rules as `handleMessage` in `realtime-client.ts`; the demo runs them live.
 * TRADE-OFF  Dropping old messages is simple and safe, but the data between a gap and the snapshot is
 *        only fixed after one more round trip. Per-topic counters also need the server to keep state.
 * SAY IT "Number every message, drop what is old, and ask for a snapshot when a number is missing."
 * SEE    apps/portal/src/shared/realtime/realtime-client.ts, packages/domain/src/realtime/protocol.ts, learn/realtime/reconnect
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Switch } from '@atlas/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

interface ClientState {
  /** The highest seq the client accepted, or null before the first message. */
  readonly lastSeq: number | null;
  readonly applied: number;
  readonly droppedOld: number;
  readonly gaps: number;
  readonly snapshots: number;
}

const INITIAL_CLIENT: ClientState = { lastSeq: null, applied: 0, droppedOld: 0, gaps: 0, snapshots: 0 };

interface ReceiveResult {
  readonly state: ClientState;
  readonly line: string;
  readonly needSnapshot: boolean;
}

/**
 * The client rule for one event. Pure: it returns the new state and a sentence that explains the decision.
 * WHY pure: the same rules as `handleMessage` in realtime-client.ts, but easy to read and to test.
 * @example receive(INITIAL_CLIENT, 1).state.lastSeq; // 1
 */
function receive(state: ClientState, seq: number): ReceiveResult {
  const last = state.lastSeq;
  if (last === null) {
    return {
      state: { ...state, lastSeq: seq, applied: state.applied + 1 },
      line: `#${seq} arrives. Nothing seen yet: APPLY.`,
      needSnapshot: false,
    };
  }
  if (seq <= last) {
    return {
      state: { ...state, droppedOld: state.droppedOld + 1 },
      line: `#${seq} arrives but we already have #${last}: DROP (old or repeated).`,
      needSnapshot: false,
    };
  }
  if (seq > last + 1) {
    return {
      state: { ...state, lastSeq: seq, applied: state.applied + 1, gaps: state.gaps + 1 },
      line: `#${seq} arrives but last seen is #${last}: GAP (we missed ${seq - last - 1}). APPLY it and ask for a snapshot.`,
      needSnapshot: true,
    };
  }
  return {
    state: { ...state, lastSeq: seq, applied: state.applied + 1 },
    line: `#${seq} arrives, last seen is #${last}: next in order, APPLY.`,
    needSnapshot: false,
  };
}

/** A snapshot replaces local state and moves `lastSeq` to the snapshot's seq. */
function receiveSnapshot(state: ClientState, seq: number): ReceiveResult {
  return {
    state: { ...state, lastSeq: seq, snapshots: state.snapshots + 1 },
    line: `Snapshot arrives, it is current up to #${seq}: SET last seen = #${seq}.`,
    needSnapshot: false,
  };
}

interface NetworkOptions {
  readonly drop: boolean;
  readonly shuffle: boolean;
}

interface SessionView {
  readonly client: ClientState;
  readonly serverSeq: number;
  readonly lostInNetwork: number;
  readonly log: readonly string[];
}

const MAX_LOG_LINES = 80;

/**
 * The simulated server, the bad network and the client in one small store.
 * WHY a class + useSyncExternalStore: delayed messages come from timers that may fire at any time.
 * An external store with a cached snapshot keeps React in sync without extra effects.
 */
class StreamSession {
  private client: ClientState = INITIAL_CLIENT;
  private serverSeq = 0;
  private lostInNetwork = 0;
  private log: string[] = [];
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly listeners = new Set<() => void>();
  private snap: SessionView = this.makeView();

  private makeView(): SessionView {
    return {
      client: this.client,
      serverSeq: this.serverSeq,
      lostInNetwork: this.lostInNetwork,
      log: this.log,
    };
  }

  /** Builds a new snapshot object and tells React. A new object is needed, or React sees no change. */
  private publish(): void {
    this.snap = this.makeView();
    for (const listener of this.listeners) listener();
  }

  private write(line: string): void {
    this.log = [...this.log, line].slice(-MAX_LOG_LINES);
  }

  private later(callback: () => void, ms: number): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      callback();
    }, ms);
    this.timers.add(timer);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SessionView => this.snap;

  private deliver(seq: number): void {
    const result = receive(this.client, seq);
    this.client = result.state;
    this.write(result.line);
    if (result.needSnapshot) {
      this.write('Client sends { type: "snapshot" } to the server.');
      // The server answers with its newest seq after a short trip.
      this.later(() => {
        const answer = receiveSnapshot(this.client, this.serverSeq);
        this.client = answer.state;
        this.write(answer.line);
        this.publish();
      }, 400);
    }
    this.publish();
  }

  /** The server makes the next message; the network may lose, repeat or delay it. */
  sendNext(options: NetworkOptions): void {
    this.serverSeq++;
    const seq = this.serverSeq;
    const roll = Math.random();
    if (options.drop && roll < 0.3) {
      this.lostInNetwork++;
      this.write(`Server sends #${seq}. The network LOSES it.`);
      this.publish();
      return;
    }
    if (options.shuffle && roll >= 0.3 && roll < 0.55) {
      this.write(`Server sends #${seq}. The network DELAYS it (arrives late, after newer ones).`);
      this.later(() => {
        this.deliver(seq);
      }, 1500);
      this.publish();
      return;
    }
    if (options.shuffle && roll >= 0.55 && roll < 0.8) {
      this.write(`Server sends #${seq}. The network REPEATS it.`);
      this.deliver(seq);
      this.later(() => {
        this.deliver(seq);
      }, 200);
      return;
    }
    this.write(`Server sends #${seq}.`);
    this.deliver(seq);
  }

  /** Clears pending timers only. It does not end the session: React Strict Mode runs cleanup and then mounts again. */
  stop(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  reset(): void {
    this.stop();
    this.client = INITIAL_CLIENT;
    this.serverSeq = 0;
    this.lostInNetwork = 0;
    this.log = [];
    this.publish();
  }
}

function Demo() {
  const [session] = useState(() => new StreamSession());
  const view = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [drop, setDrop] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      session.sendNext({ drop, shuffle });
    }, 700);
    return () => {
      clearInterval(timer);
    };
  }, [running, drop, shuffle, session]);

  // Cancel delayed deliveries and snapshot replies when the demo unmounts.
  useEffect(
    () => () => {
      session.stop();
    },
    [session],
  );

  const { client } = view;
  return (
    <DemoFrame
      title="A stream with numbered messages (simulated)"
      instructions="Turn on 'lose messages' and watch a gap trigger a snapshot. Turn on 'repeat and reorder' and watch old numbers get dropped."
    >
      <div className="grid gap-2">
        <div className="flex items-center gap-2">
          <Switch id="seq-drop" checked={drop} onCheckedChange={setDrop} />
          <Label htmlFor="seq-drop">Lose some messages (about 30%)</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="seq-shuffle" checked={shuffle} onCheckedChange={setShuffle} />
          <Label htmlFor="seq-shuffle">Repeat and reorder some messages</Label>
        </div>
      </div>

      <Toolbar label="Stream controls">
        <Button
          size="sm"
          onClick={() => {
            setRunning(!running);
          }}
        >
          {running ? 'Stop sending' : 'Start sending'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            session.sendNext({ drop, shuffle });
          }}
        >
          Send one message
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setRunning(false);
            session.reset();
          }}
        >
          Reset
        </Button>
        <Badge tone="outline">Last seen by client: {client.lastSeq === null ? 'none' : `#${client.lastSeq}`}</Badge>
      </Toolbar>

      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Sent by server" value={view.serverSeq} />
        <Stat
          label="Lost in network"
          value={view.lostInNetwork}
          {...(view.lostInNetwork > 0 ? { tone: 'bad' as const } : {})}
        />
        <Stat label="Applied" value={client.applied} tone="good" />
        <Stat label="Dropped as old" value={client.droppedOld} />
        <Stat label="Gaps found" value={client.gaps} {...(client.gaps > 0 ? { tone: 'bad' as const } : {})} />
        <Stat label="Snapshots" value={client.snapshots} />
      </div>

      <LogView label="What the client decided (newest last)" lines={view.log} empty="Press 'Send one message'." />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        Inside one WebSocket connection, TCP keeps messages in order and does not repeat them. But the app on top of it
        can still see wrong data. Messages sent while the connection was down are lost. A server that replays or retries
        after a reconnect can send the same message twice. Messages that reach the client by two paths (for example two
        servers, or a socket plus an HTTP refetch) can arrive in a different order. Without a check, the screen is wrong
        and no error appears. The Atlas dev panel can also make the mock server drop a share of messages on purpose, so
        you can watch the gap rule work.
      </p>
      <h3>The protocol rule</h3>
      <p>
        The server gives each message a <code>seq</code> number that grows by one for each topic. The client remembers
        the last number it accepted and compares:
      </p>
      <ul>
        <li>
          <code>seq &lt;= last</code>: old or repeated. <strong>Drop it.</strong> This makes handling{' '}
          <em>idempotent</em>: the same message twice has the same effect as once.
        </li>
        <li>
          <code>seq == last + 1</code>: the next one. Apply it.
        </li>
        <li>
          <code>seq &gt; last + 1</code>: <strong>a gap</strong>. Something is missing. Count it, ask for a{' '}
          <code>snapshot</code>, and continue.
        </li>
      </ul>
      <h3>Why a snapshot and not a retry</h3>
      <p>
        The client could ask for the missing message numbers only. That makes the server keep a history of every
        message. A snapshot is simpler: the server sends its current state and its current <code>seq</code>. The client
        replaces its state, and every older message that arrives later is dropped by the first rule. The same trick
        fixes a reconnect (see the reconnect lesson).
      </p>
      <h3>In Atlas</h3>
      <p>
        <code>ServerMessageSchema</code> in the domain package defines the <code>event</code> and <code>snapshot</code>{' '}
        messages. <code>WebSocketRealtimeClient.handleMessage</code> keeps a <code>lastSeq</code> per topic and counts
        gaps in <code>getStats()</code>. The demo above copies those rules into a pure function so you can read them.
      </p>
      <Compare
        beforeNote="Trust the connection. A lost or repeated message silently corrupts the screen."
        before={`socket.onmessage = (m) => {
  const event = JSON.parse(m.data);
  addEvent(event); // duplicate? out of order? missing one?
};`}
        afterNote="Check the number first. Old: drop. Gap: resync from a snapshot."
        after={`const last = lastSeq.get(topic);
if (last !== undefined && message.seq <= last) return; // duplicate or late
if (last !== undefined && message.seq > last + 1) {
  stats.gaps++;
  requestSnapshot(topic); // we missed something
}
lastSeq.set(topic, message.seq);
notifyListeners(message);`}
      />
      <CodeBlock
        title="The message shape (packages/domain/src/realtime/protocol.ts)"
        code={`{ type: 'event', topic: 'events', seq: 42, sentAt: 1700000000000, payload: { ... } }
{ type: 'snapshot', topic: 'events', seq: 42, data: { ... } } // seq of the last event it includes`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'realtime/ordering-and-gaps',
  track: 'realtime',
  title: 'Ordering, duplicates and gaps',
  summary: 'Use per-topic sequence numbers to drop repeats, detect lost messages and resync from a snapshot.',
  sayIt: 'Number every message, drop what is old, and ask for a snapshot when a number is missing.',
  order: 30,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'handleMessage: drop old seq, count gaps, request a snapshot.',
    },
    { path: 'packages/domain/src/realtime/protocol.ts', note: 'zod schemas for event and snapshot messages with seq.' },
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.test.ts',
      note: 'Tests for gaps and duplicates with a fake socket.',
    },
  ],
  questions: [
    {
      q: 'How does the client know it lost a message?',
      a: 'The server puts a sequence number on every message of a topic, and the number grows by one. The client keeps the last number it accepted. If the next number is more than last plus one, a message is missing. The client counts a gap and asks the server for a snapshot. Without numbers, a lost message is invisible.',
      pocket: 'A per-topic seq; a jump bigger than one is a gap.',
    },
    {
      q: 'What do you do with a duplicate or an out-of-order message?',
      a: 'If its seq is smaller than or equal to the last one, I drop it. This makes the handler idempotent, so a repeat has no effect. A late message is usually already covered by a snapshot or by newer data. The rule is cheap: one number comparison per message.',
      pocket: 'Drop seq <= last; handling stays idempotent.',
    },
    {
      q: 'Why resync from a snapshot instead of asking for the missing messages?',
      a: 'Asking for missing messages needs the server to store a history for every client and topic. A snapshot only needs the current state and its seq. The client replaces local state and continues from that number, and any older message is dropped by the normal rule. It is also the same code path that I need after a reconnect.',
      pocket: 'A snapshot needs no history and also fixes reconnects.',
    },
    {
      q: 'What can go wrong with a snapshot?',
      a: 'Events can arrive while the snapshot is on its way, so the client must compare seq numbers, not times. The snapshot carries the seq of the last event it includes, so the client knows where to continue. Events with a smaller seq are dropped, and bigger ones are applied. I must also avoid asking for a snapshot on every message of a long gap.',
      pocket: 'Compare seq, not time; the snapshot carries its own seq.',
    },
  ],
});

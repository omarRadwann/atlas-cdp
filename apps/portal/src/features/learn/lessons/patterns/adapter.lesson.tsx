/**
 * WHAT   Lesson: the Adapter pattern, shown with two transports of different shapes wrapped into one `Feed`.
 * WHY    Atlas wraps `WebSocket` in `RealtimeClient` and `fetch` in `HttpClient`. The same idea
 *        shows up in interviews as "how do you hide a third-party API behind your own interface?"
 * TOPIC  Adapter pattern; dependency inversion; cleanup functions.
 * HOW    Two invented transports have different APIs: one uses a single `onmessage` callback,
 *        the other is an `EventTarget` that dispatches events. An adapter for each turns its
 *        messages into one `Feed` interface (`subscribe(listener) => unsubscribe`). The consumer
 *        component only knows `Feed`, so a switch swaps the transport and the consumer is unchanged.
 * TRADE-OFF  An adapter is one more layer to read and test. It is worth it when the outside API is
 *        awkward, likely to change, or has more than one version.
 * SAY IT "An adapter translates an awkward outside API into the small interface my code wants."
 * SEE    apps/portal/src/shared/realtime/realtime-client.ts, learn/solid/dependency-inversion
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Button, Label, Switch } from '@atlas/ui';
import { useEffect, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Toolbar } from '../../components/index.ts';

// ---- The interface my app wants ------------------------------------------------------------

interface FeedMessage {
  readonly id: number;
  readonly text: string;
}
type Unsubscribe = () => void;

/** The only thing the consumer knows about. */
interface Feed {
  subscribe(listener: (message: FeedMessage) => void): Unsubscribe;
}

// ---- Two invented transports with different shapes (simulated; no network) -----------------

/** Shape 1: one callback slot, and the payload is a raw string like "7|hello". */
class CallbackSocket {
  onmessage: ((data: string) => void) | null = null;
  private counter = 0;
  /** Simulates the server pushing one message. Returns the raw wire text for the log. */
  simulateIncoming(): string {
    this.counter += 1;
    const raw = `${this.counter}|callback hello ${this.counter}`;
    this.onmessage?.(raw);
    return raw;
  }
}

interface TickDetail {
  readonly serial: number;
  readonly body: string;
}

function isTickDetail(value: unknown): value is TickDetail {
  return typeof value === 'object' && value !== null && 'serial' in value && 'body' in value;
}

/** Shape 2: an EventTarget. Many listeners are allowed; the payload is an object in `detail`. */
class EventSocket extends EventTarget {
  private counter = 0;
  simulateIncoming(): string {
    this.counter += 1;
    const detail: TickDetail = { serial: this.counter, body: `event hello ${this.counter}` };
    this.dispatchEvent(new CustomEvent<TickDetail>('tick', { detail }));
    return JSON.stringify(detail);
  }
}

// ---- Adapters: translate each shape into `Feed` --------------------------------------------

function adaptCallbackSocket(socket: CallbackSocket): Feed {
  return {
    subscribe(listener) {
      socket.onmessage = (raw) => {
        const [id, text] = raw.split('|');
        listener({ id: Number(id), text: text ?? '' });
      };
      // PITFALL: this socket has ONE slot. A second subscriber would replace the first.
      // The adapter is the right place to hide that limit (here we only allow one consumer).
      return () => {
        socket.onmessage = null;
      };
    },
  };
}

function adaptEventSocket(socket: EventSocket): Feed {
  return {
    subscribe(listener) {
      const handler = (event: Event) => {
        // WHY a check: addEventListener gives a plain `Event`. Narrow before reading `detail`.
        if (!(event instanceof CustomEvent)) return;
        const detail: unknown = event.detail;
        if (isTickDetail(detail)) listener({ id: detail.serial, text: detail.body });
      };
      socket.addEventListener('tick', handler);
      return () => {
        socket.removeEventListener('tick', handler);
      };
    },
  };
}

// ---- The consumer: depends only on `Feed` --------------------------------------------------

function FeedConsumer({ feed, name }: { feed: Feed; name: string }) {
  const [lines, setLines] = useState<readonly string[]>([]);
  useEffect(
    () =>
      // The cleanup is the unsubscribe the adapter returned.
      feed.subscribe((message) => {
        // WHY a callback in setState: several messages can arrive before React renders.
        setLines((previous) => [...previous, `#${message.id}: ${message.text}`]);
      }),
    [feed],
  );
  return <LogView label={`Messages seen by the consumer (${name})`} lines={lines} empty="No messages yet. Push one." />;
}

function Demo() {
  // Both transports and both adapters live as long as the demo.
  const [parts] = useState(() => {
    const callbackSocket = new CallbackSocket();
    const eventSocket = new EventSocket();
    return {
      callbackSocket,
      eventSocket,
      callbackFeed: adaptCallbackSocket(callbackSocket),
      eventFeed: adaptEventSocket(eventSocket),
    };
  });
  const [useEvents, setUseEvents] = useState(false);
  const [wire, setWire] = useState<readonly string[]>([]);

  const feed = useEvents ? parts.eventFeed : parts.callbackFeed;
  const name = useEvents ? 'EventTarget adapter' : 'callback adapter';

  return (
    <DemoFrame
      title="One Feed, two transports"
      instructions="Press Push message, then flip the switch and push again. The consumer component is the same; only the adapter changes."
    >
      <Toolbar label="Transport">
        <Switch id="adapter-switch" checked={useEvents} onCheckedChange={setUseEvents} />
        <Label htmlFor="adapter-switch">Use the EventTarget transport</Label>
        <Button
          size="sm"
          onClick={() => {
            const raw = useEvents ? parts.eventSocket.simulateIncoming() : parts.callbackSocket.simulateIncoming();
            setWire((previous) => [...previous, `${useEvents ? 'event' : 'callback'} wire: ${raw}`]);
          }}
        >
          Push message (simulated server)
        </Button>
      </Toolbar>
      <LogView label="Raw wire data (each transport has its own shape)" lines={wire} empty="Nothing sent yet." />
      {/* WHY key: a new adapter means a fresh log, so the two lists are not mixed together. */}
      <FeedConsumer key={name} feed={feed} name={name} />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        An <strong>Adapter</strong> wraps one API so it looks like another. You write the interface your app wants, then
        a small adapter per outside API that translates to it. The rest of the app never sees the outside shape.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>WebSocketRealtimeClient</code> adapts the browser <code>WebSocket</code> (<code>onmessage</code>, string
          payloads, no topics) to <code>RealtimeClient</code> (<code>subscribe(topic, listener)</code>, typed events,
          reconnect).
        </li>
        <li>
          <code>FetchHttpClient</code> adapts <code>fetch</code> (whose promise resolves even on a 404, and which
          returns untyped JSON) to <code>HttpClient</code> (a typed result, one error type).
        </li>
        <li>
          <code>dagreLayout</code> in the pipelines feature adapts the dagre library to Atlas&apos;s own{' '}
          <code>LayoutStrategy</code> interface. It also converts dagre&apos;s centre points to the top-left corners
          that React Flow wants.
        </li>
        <li>
          Honest note: the realtime and HTTP clients do more than translate. They also add reconnect, heartbeats and
          error mapping. The adapter part is the translation; the rest is extra behaviour behind the same interface.
        </li>
        <li>
          Features import the interface only. Tests pass a fake that implements the same interface, which is dependency
          inversion.
        </li>
      </ul>
      <Compare
        beforeNote="The component knows the socket shape. Changing transport means editing every component."
        before={`useEffect(() => {
  socket.onmessage = (raw) => {
    const [id, text] = raw.split('|');
    setLines((l) => [...l, text]);
  };
  return () => { socket.onmessage = null; };
}, []);`}
        afterNote="The component knows only Feed. Each transport gets one small adapter."
        after={`interface Feed {
  subscribe(l: (m: FeedMessage) => void): () => void;
}
useEffect(() => feed.subscribe(
  (m) => setLines((l) => [...l, m.text]),
), [feed]);`}
      />
      <CodeBlock
        title="An adapter is mostly translation plus a cleanup"
        code={`const adaptEventSocket = (socket: EventSocket): Feed => ({
  subscribe(listener) {
    const handler = (e: Event) => { /* narrow, then listener(...) */ };
    socket.addEventListener('tick', handler);
    return () => socket.removeEventListener('tick', handler);
  },
});`}
      />
      <p>
        Adapter is not Facade. An adapter makes one existing thing match an interface that the client already expects;
        the work is translation. A facade gives a new, simpler front door to a subsystem of many parts; the work is
        simplification. A proxy keeps the same interface as the real object and controls access to it.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/adapter',
  track: 'patterns',
  title: 'Adapter pattern (WebSocket and fetch)',
  summary:
    'Wrap awkward outside APIs behind your own small interface so the app code never changes when the transport does.',
  sayIt:
    'An adapter translates an awkward outside API into the small interface my code wants, so only the adapter changes when the outside changes.',
  order: 30,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'WebSocketRealtimeClient adapts WebSocket to the RealtimeClient interface.',
    },
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'FetchHttpClient adapts fetch to the HttpClient interface.',
    },
    {
      path: 'apps/portal/src/features/pipelines/layout/dagre-strategy.ts',
      note: 'dagreLayout adapts the dagre library to the LayoutStrategy interface.',
    },
  ],
  questions: [
    {
      q: 'What is the Adapter pattern?',
      a: 'An adapter converts the interface of one class or API into the interface your code expects. I define the interface I want first, then write a small wrapper for each outside API. The rest of the app depends only on my interface. In Atlas, RealtimeClient wraps WebSocket and HttpClient wraps fetch.',
      pocket: 'A wrapper that makes an outside API match the interface you chose.',
    },
    {
      q: 'Why wrap fetch or WebSocket instead of using them directly?',
      a: 'The raw APIs are low level. The fetch promise resolves even on a 404, the JSON is untyped, and it throws a plain TypeError when offline. A wrapper fixes all of that once, in one place. It also lets tests pass a fake that has the same interface. And I can change the transport later without touching features.',
      pocket: 'One place for error handling and types, and a seam for tests.',
    },
    {
      q: 'What is the difference between Adapter, Facade and Proxy?',
      a: 'An adapter changes the shape of one API to match an interface you need. A facade gives a simpler front door to a whole subsystem of many parts. A proxy has the same interface as the real object and controls access to it, for example to cache or to log. All three wrap something, but the reason is different: translate, simplify or control.',
      pocket: 'Adapter translates, facade simplifies, proxy controls access.',
    },
  ],
});

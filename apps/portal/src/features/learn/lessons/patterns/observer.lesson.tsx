/**
 * WHAT   Lesson: the Observer pattern (and how it differs from pub/sub), read with `useSyncExternalStore`.
 * WHY    Realtime updates, Redux and Zustand are all observers under the hood. Interviewers ask
 *        "how would you build a store?" and "how do you avoid memory leaks with subscriptions?"
 * TOPIC  Observer pattern; Observer vs publish/subscribe; `useSyncExternalStore`; unsubscribe in cleanup.
 * HOW    A tiny store has `subscribe(listener) => unsubscribe`, `getSnapshot()` and `emit()`.
 *        Subscriber widgets are added and removed at run time. A clean widget unsubscribes in its
 *        effect cleanup. A leaky widget forgets to, so after you remove it, it still receives
 *        messages and the subscriber count never goes down.
 * TRADE-OFF  Observers decouple the sender from the receivers, but it is harder to see who reacts
 *        to what. A forgotten unsubscribe is a silent leak.
 * SAY IT "Observer is subscribe and unsubscribe; the leak is the subscribe that nobody cleans up."
 * SEE    apps/portal/src/shared/realtime/hooks.ts, learn/react-internals/use-sync-external-store
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button } from '@atlas/ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

// ---- A tiny observable store ---------------------------------------------------------------

interface Store<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
  set: (next: T) => void;
  size: () => number;
}

function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => value,
    set(next) {
      value = next;
      // WHY copy: a listener may unsubscribe while we loop, and a Set changes under our feet.
      for (const listener of [...listeners]) listener();
    },
    size: () => listeners.size,
  };
}

interface Message {
  readonly seq: number;
  readonly text: string;
}

interface DeliveryRow {
  readonly seq: number;
  readonly text: string;
  readonly receivers: readonly string[];
}

/** Pure: adds one receiver (or none) to the row for this message. */
function addReceipt(rows: readonly DeliveryRow[], message: Message, receiver: string | null): readonly DeliveryRow[] {
  const existing = rows.find((row) => row.seq === message.seq);
  if (!existing) {
    return [...rows, { seq: message.seq, text: message.text, receivers: receiver ? [receiver] : [] }];
  }
  if (!receiver) return rows;
  return rows.map((row) => (row.seq === message.seq ? { ...row, receivers: [...row.receivers, receiver] } : row));
}

/** The demo's model: a bus (messages), a live subscriber count, and a delivery log. */
function createModel() {
  const messages = createStore<Message>({ seq: 0, text: '(none yet)' });
  const subscribers = createStore(0);
  const deliveries = createStore<readonly DeliveryRow[]>([]);

  const bus = {
    subscribe: (listener: () => void) => {
      const off = messages.subscribe(listener);
      subscribers.set(messages.size());
      return () => {
        off();
        subscribers.set(messages.size());
      };
    },
    getSnapshot: messages.getSnapshot,
  };

  function emit(text: string) {
    const next: Message = { seq: messages.getSnapshot().seq + 1, text };
    messages.set(next);
    // Make sure a message with no receivers still shows in the log.
    deliveries.set(addReceipt(deliveries.getSnapshot(), next, null));
  }
  function receive(receiver: string) {
    const message = messages.getSnapshot();
    deliveries.set(addReceipt(deliveries.getSnapshot(), message, receiver));
  }
  return { bus, subscribers, deliveries, emit, receive };
}
type Model = ReturnType<typeof createModel>;

// ---- Subscriber widgets --------------------------------------------------------------------

type WidgetKind = 'clean' | 'leaky';
interface WidgetItem {
  readonly id: number;
  readonly kind: WidgetKind;
}

function SubscriberWidget({ item, model }: { item: WidgetItem; model: Model }) {
  const label = `${item.kind} ${item.id}`;
  const subscribed = useRef(false);

  useEffect(() => {
    if (item.kind === 'clean') {
      // GOOD: the returned function is the cleanup. React calls it when the widget unmounts.
      return model.bus.subscribe(() => model.receive(label));
    }
    // BAD on purpose: no cleanup. The guard stops Strict Mode's second effect run from
    // subscribing twice, so the demo shows exactly one leak per leaky widget.
    if (!subscribed.current) {
      subscribed.current = true;
      model.bus.subscribe(() => model.receive(label));
    }
    return undefined;
  }, [item.kind, label, model]);

  return (
    <Badge tone={item.kind === 'clean' ? 'success' : 'warning'}>
      {item.kind === 'clean' ? 'Clean' : 'Leaky'} widget {item.id}
    </Badge>
  );
}

/** Reads the latest message with useSyncExternalStore: the right way to read a store in React. */
function LatestMessage({ model }: { model: Model }) {
  const message = useSyncExternalStore(model.bus.subscribe, model.bus.getSnapshot);
  return (
    <p className="text-sm">
      Latest message: <strong>{message.text}</strong> (seq {message.seq})
    </p>
  );
}

function SubscriberCount({ model }: { model: Model }) {
  const count = useSyncExternalStore(model.subscribers.subscribe, model.subscribers.getSnapshot);
  return <Stat label="Live subscribers (incl. the reader below)" value={count} />;
}

function DeliveryLog({ model }: { model: Model }) {
  const rows = useSyncExternalStore(model.deliveries.subscribe, model.deliveries.getSnapshot);
  const lines = rows.map(
    (row) => `message ${row.seq} "${row.text}" -> ${row.receivers.length === 0 ? 'nobody' : row.receivers.join(', ')}`,
  );
  return <LogView label="Who received each message" lines={lines} empty="Emit a message." />;
}

function Demo() {
  const [model] = useState(createModel);
  const [widgets, setWidgets] = useState<readonly WidgetItem[]>([]);
  const [nextId, setNextId] = useState(1);
  const [sent, setSent] = useState(0);

  const add = (kind: WidgetKind) => {
    setWidgets([...widgets, { id: nextId, kind }]);
    setNextId(nextId + 1);
  };

  return (
    <DemoFrame
      title="Subscribers coming and going"
      instructions="Add two clean widgets and emit. Remove one and emit again. Then add a leaky widget, remove it, and emit: it still receives messages and the count stays up."
    >
      <Toolbar label="Subscribers">
        <Button size="sm" variant="secondary" onClick={() => add('clean')}>
          Add clean widget
        </Button>
        <Button size="sm" variant="outline" onClick={() => add('leaky')}>
          Add leaky widget
        </Button>
        <Button
          size="sm"
          onClick={() => {
            model.emit(`ping ${sent + 1}`);
            setSent(sent + 1);
          }}
        >
          Emit message
        </Button>
      </Toolbar>

      <div aria-live="polite" className="flex flex-wrap gap-2">
        <SubscriberCount model={model} />
        <Stat label="Widgets on screen" value={widgets.length} />
      </div>

      <ul aria-label="Mounted widgets" className="flex flex-wrap gap-2">
        {widgets.length === 0 ? <li className="list-none text-sm text-muted-foreground">No widgets mounted.</li> : null}
        {widgets.map((item) => (
          <li key={item.id} className="flex list-none items-center gap-1 rounded-md border bg-background p-1">
            <SubscriberWidget item={item} model={model} />
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Remove ${item.kind} widget ${item.id}`}
              onClick={() => setWidgets(widgets.filter((w) => w.id !== item.id))}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>

      <LatestMessage model={model} />
      <DeliveryLog model={model} />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        In the <strong>Observer pattern</strong>, one object (the subject) keeps a list of listeners and calls them when
        it changes. The subject does not know what the listeners do. The contract is small:{' '}
        <code>subscribe(listener)</code> returns an <code>unsubscribe</code> function. The demo store is a subject.
      </p>
      <p>
        <strong>Publish/subscribe</strong> is a close cousin, but not the same thing. In pub/sub, publishers and
        subscribers do not know each other at all. Both talk to a middle part (a broker or an event bus) through named
        topics, and delivery is often asynchronous or across a network. In Observer, the listeners subscribe to the
        subject itself.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>RealtimeClient.subscribe(topic, listener)</code> returns an <code>Unsubscribe</code>. This is pub/sub:
          the server is the broker and topics are the channels. The first listener of a topic tells the server to send
          it; the last one tells it to stop. Inside the client, each topic keeps a set of listeners, which is plain
          Observer.
        </li>
        <li>
          <code>useRealtimeStatus</code> reads the connection status with <code>useSyncExternalStore</code>, so React
          reads the same value for the whole render (no tearing).
        </li>
        <li>
          <code>useRealtimeTopic</code> subscribes in an effect and returns the unsubscribe as the cleanup.
        </li>
        <li>
          The Redux listener middleware in <code>app/store/listeners.ts</code> is the same idea for actions: run a side
          effect when an action happens.
        </li>
      </ul>
      <Compare
        beforeNote="Subscribes and never cleans up. Every mount adds another listener that lives forever."
        before={`useEffect(() => {
  store.subscribe(() => setValue(store.getSnapshot()));
}, []);
// remove the component: the listener stays,
// and calls setState on something that is gone`}
        afterNote="Reads with useSyncExternalStore. React subscribes and unsubscribes for you."
        after={`const value = useSyncExternalStore(
  store.subscribe,
  store.getSnapshot,
);
// manual effect? return the unsubscribe:
useEffect(() => store.subscribe(onChange), []);`}
      />
      <CodeBlock
        title="The whole pattern in a few lines"
        code={`const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l); // the unsubscribe
};
const emit = () => listeners.forEach((l) => l());`}
      />
      <p>
        <code>getSnapshot</code> must return the same value when nothing changed. A new object every call makes React
        loop. Store immutable snapshots and replace them on change.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/observer',
  track: 'patterns',
  title: 'Observer pattern (vs pub/sub, with useSyncExternalStore)',
  summary: 'Build a tiny store, read it with useSyncExternalStore, and see how a missing unsubscribe leaks.',
  sayIt: 'Observer is subscribe and unsubscribe; the leak is the subscribe that nobody cleans up.',
  order: 40,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/realtime/hooks.ts',
      note: 'useRealtimeStatus (useSyncExternalStore) and useRealtimeTopic (subscribe with cleanup).',
    },
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'subscribe(topic, listener) returns an Unsubscribe.',
    },
    { path: 'apps/portal/src/app/store/listeners.ts', note: 'Listener middleware: Observer for Redux actions.' },
  ],
  questions: [
    {
      q: 'How would you explain the Observer pattern in a React app?',
      a: 'A subject keeps a set of listeners. Anyone can subscribe and gets back an unsubscribe function. When something changes, the subject calls every listener. The subject does not know who they are, so sender and receivers stay decoupled. In React I read such a store with useSyncExternalStore.',
      pocket: 'Subject keeps listeners; subscribe returns unsubscribe; emit calls them all.',
    },
    {
      q: 'Are Observer and pub/sub the same thing?',
      a: 'They are related but not the same. In Observer, listeners subscribe directly to the subject, and the subject calls them, usually at once. In pub/sub, publishers and subscribers do not know each other; they share a broker and named topics. Pub/sub is often asynchronous and can cross a network. The Atlas realtime client is pub/sub with the server as the broker, and each topic inside the client is a small Observer.',
      pocket: 'Observer: listen to the subject. Pub/sub: both sides talk to a broker by topic.',
    },
    {
      q: 'Why use useSyncExternalStore instead of useState plus useEffect?',
      a: 'With useEffect the component first renders with an old value, then updates, which can show a wrong frame. With concurrent rendering, different parts of the tree could also read different values in one render, which is called tearing. useSyncExternalStore reads the snapshot during render and re-checks it, so the whole render sees one value. It also handles subscribe and unsubscribe for you.',
      pocket: 'It prevents tearing and stale first frames for external stores.',
    },
    {
      q: 'How do you avoid memory leaks with subscriptions?',
      a: 'Always return the unsubscribe function from the effect, so React runs it on unmount. Keep the subscription tied to the lifetime of the component. Check that the subscriber count goes back down after unmount. In Atlas, useRealtimeTopic does this and the last listener of a topic also tells the server to stop sending it.',
      pocket: 'Return the unsubscribe from the effect cleanup, and check the count drops.',
    },
    {
      q: 'What must getSnapshot return?',
      a: 'It must return the same value, by reference, as long as the store has not changed. If it builds a new object on every call, React sees a change every time and can loop forever. So I keep an immutable snapshot in the store and replace it only when data changes. Derived values should be computed from the snapshot after reading it.',
      pocket: 'A stable reference until something really changes.',
    },
  ],
});

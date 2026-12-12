/**
 * WHAT   Lesson: the Interface segregation principle in React: small prop types and
 *        read-only vs write-only store slices.
 * WHY    A component that takes the whole `Customer` object re-renders when any field changes,
 *        is hard to reuse and hard to test. Interviewers like this one because it links SOLID
 *        to real render performance.
 * TOPIC  SOLID: I (interface segregation); `memo`; narrow props; `Pick`; Readable/Writable slices.
 * HOW    A live "customer" record changes a field the badge does not show (`lastSeen`) on a timer.
 *        Two memoized badges show the same name and tier: the "fat" one takes the whole
 *        customer, the "slim" one takes only `name` and `tier`. Render counters show that only
 *        the fat one re-renders. A second part shows a component that only needs to write.
 * TRADE-OFF  Narrow props mean the parent picks fields, which is a little more code at each call.
 * SAY IT "Depend on the smallest interface you need: narrow props render less and reuse more."
 * SEE    apps/portal/src/app/store/hooks.ts, learn/state/zustand
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Switch } from '@atlas/ui';
import { memo, useEffect, useId, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { Compare, DemoFrame, Prose, RenderCounter, Stat, Toolbar } from '../../components/index.ts';

interface Customer {
  readonly id: string;
  readonly name: string;
  readonly tier: 'gold' | 'silver';
  readonly email: string;
  readonly city: string;
  readonly lastSeen: number;
  readonly orders: number;
}

/** "Fat" interface: asks for everything, uses two fields. */
const FatBadge = memo(function FatBadge({ customer }: { customer: Customer }) {
  return (
    <div className="grid gap-1 rounded-md border bg-background p-2">
      <span className="text-xs text-muted-foreground">Takes the whole Customer</span>
      <span className="flex flex-wrap items-center gap-2">
        <strong>{customer.name}</strong>
        <Badge tone={customer.tier === 'gold' ? 'warning' : 'neutral'}>{customer.tier}</Badge>
      </span>
      <RenderCounter label="Fat badge renders" />
    </div>
  );
});

/** "Slim" interface: asks only for what it shows. `Pick` keeps it tied to the real type. */
type BadgeProps = Pick<Customer, 'name' | 'tier'>;
const SlimBadge = memo(function SlimBadge({ name, tier }: BadgeProps) {
  return (
    <div className="grid gap-1 rounded-md border bg-background p-2">
      <span className="text-xs text-muted-foreground">Takes only name and tier</span>
      <span className="flex flex-wrap items-center gap-2">
        <strong>{name}</strong>
        <Badge tone={tier === 'gold' ? 'warning' : 'neutral'}>{tier}</Badge>
      </span>
      <RenderCounter label="Slim badge renders" />
    </div>
  );
});

/** A writer that needs only one action, not the whole store. Easy to test with one fake function. */
function PromoteButton({ onPromote, disabled }: { onPromote: () => void; disabled: boolean }) {
  return (
    <Button size="sm" variant="outline" disabled={disabled} onClick={onPromote}>
      Promote to gold
    </Button>
  );
}

const START: Customer = {
  id: 'cus_demo_1',
  name: 'Hala Mansour',
  tier: 'silver',
  email: 'hala@example.test',
  city: 'Abu Dhabi',
  lastSeen: 0,
  orders: 3,
};

function Demo() {
  const liveId = useId();
  const [customer, setCustomer] = useState<Customer>(START);
  const [live, setLive] = useState(true);

  // A field the badges do not show changes every 700 ms, like "last seen" from a live feed.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      // Functional update: no side effects inside, so Strict Mode double calls are safe.
      setCustomer((c) => ({ ...c, lastSeen: c.lastSeen + 1 }));
    }, 700);
    return () => {
      clearInterval(timer);
    };
  }, [live]);

  return (
    <DemoFrame
      title="Fat props vs slim props"
      instructions="Watch the counters while 'last seen' ticks. Both badges are memoized, but only the slim one can skip renders. Then promote the customer: now both must re-render, which is correct."
    >
      <Toolbar label="Controls">
        <span className="flex items-center gap-2">
          <Switch id={liveId} checked={live} onCheckedChange={setLive} />
          <Label htmlFor={liveId}>Live updates to lastSeen</Label>
        </span>
        <Button size="sm" variant="outline" onClick={() => setCustomer((c) => ({ ...c, orders: c.orders + 1 }))}>
          Add an order (unrelated field)
        </Button>
        <PromoteButton
          disabled={customer.tier === 'gold'}
          onPromote={() => setCustomer((c) => ({ ...c, tier: 'gold' }))}
        />
        <Button size="sm" variant="ghost" onClick={() => setCustomer(START)}>
          Reset
        </Button>
      </Toolbar>
      <div className="flex flex-wrap gap-2" aria-live="off">
        <Stat label="lastSeen (ticks)" value={customer.lastSeen} />
        <Stat label="orders" value={customer.orders} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <FatBadge customer={customer} />
        <SlimBadge name={customer.name} tier={customer.tier} />
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Interface segregation principle</strong>: no client should depend on methods or data it does not
        use. In React the &quot;interface&quot; of a component is its <strong>props type</strong>, and the interface of
        a store is the <strong>slice</strong> a component reads or the actions it calls.
      </p>
      <h3>Why it matters in React</h3>
      <ul>
        <li>
          <strong>Rendering</strong>: <code>memo</code> compares props. With immutable updates, a big object prop is a
          new object after a change to <em>any</em> field, so <code>memo</code> cannot skip renders caused by fields the
          component never shows. Small primitive props let it skip them.
        </li>
        <li>
          <strong>Reuse</strong>: a badge that takes <code>name</code> and <code>tier</code> works for customers,
          segment owners and audit rows. One that takes <code>Customer</code> works only for customers.
        </li>
        <li>
          <strong>Tests</strong>: a component that needs one callback needs one fake, not a whole mocked store.
        </li>
        <li>
          <strong>Structural typing helps</strong>: TypeScript accepts any object that has the members an interface
          lists. <code>WebSocketRealtimeClient</code> asks for a <code>SocketLike</code> (readyState, send, close and
          four handlers), so a real <code>WebSocket</code> fits, and a test fake only needs those few members.
        </li>
      </ul>
      <Compare
        beforeNote="The badge depends on the whole Customer and the whole store. Any change re-renders it; tests must build a full customer."
        before={`function CustomerBadge({ customer }: { customer: Customer }) {
  const store = useCustomerStore(); // everything: read + write
  return <Badge>{customer.name} · {customer.tier}</Badge>;
}`}
        afterNote="It asks only for what it uses. Readers get a selector; writers get one action."
        after={`type BadgeProps = Pick<Customer, 'name' | 'tier'>;
const CustomerBadge = memo(({ name, tier }: BadgeProps) => (
  <Badge>{name} · {tier}</Badge>
));

const tier = useCustomerStore((s) => s.tier);       // Readable
const promote = useCustomerStore((s) => s.promote); // Writable`}
      />
      <p>
        Atlas follows the same rule in its stores: components select one value with <code>useAppSelector</code> or a
        Zustand selector. The pipeline editor store gives readers <code>useEditorStore(selector)</code> and writers{' '}
        <code>useEditorActions()</code>. The actions object never changes, so a component that only calls actions does
        not re-render while a node is dragged. The pipeline validator also depends on a two-method{' '}
        <code>NodeCatalogue</code> (<code>find</code> and <code>all</code>), not on the whole catalogue module.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'solid/interface-segregation',
  track: 'solid',
  title: 'I: Interface segregation',
  summary: 'Small prop types and separate read/write slices: components render less, reuse more and test easily.',
  sayIt: 'Depend on the smallest interface you need: narrow props render less and reuse more.',
  order: 40,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/app/store/hooks.ts',
      note: 'Typed hooks that select one value instead of the whole state.',
    },
    {
      path: 'packages/ui/src/components/badge.tsx',
      note: 'A primitive with a tiny props interface (tone + span props).',
    },
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'SocketLike: only the parts of WebSocket the client uses.',
    },
    {
      path: 'apps/portal/src/features/pipelines/store.ts',
      note: 'useEditorStore(selector) for reads, useEditorActions() for writes.',
    },
    { path: 'packages/domain/src/pipelines/catalogue.ts', note: 'NodeCatalogue: the two methods the validator needs.' },
  ],
  questions: [
    {
      q: 'How does the interface segregation principle apply to React components?',
      a: 'A component should only ask for the props it uses. If a badge needs a name and a tier, it should not take the whole customer object. Small props make memo work, because unrelated changes do not create new prop values. They also make the component reusable in other places and easy to test with simple values. I often use Pick on the domain type so the props stay in sync.',
      pocket: 'Ask only for the props you use; Pick from the domain type.',
    },
    {
      q: 'Why did memo not stop re-renders when the prop was an object?',
      a: 'memo compares each prop with Object.is. With immutable updates, any change to the customer makes a new customer object, even if the fields the component shows are the same. So the comparison fails and the component renders. Passing the two primitive fields instead lets memo see that nothing it uses changed. A custom compare function also works but is easy to get wrong.',
      pocket: 'A new object every change defeats memo; pass primitives.',
    },
    {
      q: 'What is a Readable vs Writable slice of a store, and why split them?',
      a: 'A readable slice is the data a component shows, picked with a selector. A writable slice is the actions it calls. Components that only call an action should not subscribe to data, so they never re-render on data changes. It also documents intent: this component can change the store, that one only reads. In tests I can pass one fake action instead of a whole store.',
      pocket: 'Select data and actions separately: writers do not re-render on reads.',
    },
  ],
});

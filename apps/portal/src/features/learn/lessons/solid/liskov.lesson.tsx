/**
 * WHAT   Lesson: the Liskov substitution principle, shown with swappable realtime sources.
 * WHY    Atlas swaps implementations everywhere: the WebSocket client and the fake test client,
 *        layout strategies, the two identity-graph renderers. Swapping is only safe if every
 *        implementation keeps the same promises.
 * TOPIC  SOLID: L (Liskov substitution); interface contracts; test doubles.
 * HOW    One `EventSource`-like interface with a written contract: `subscribe` returns an
 *        unsubscribe function, events arrive in order, unsubscribe stops delivery, and it never
 *        throws. Three implementations: an in-memory one, a fake test one, and a "broken" one
 *        that compiles but breaks the contract (it ignores unsubscribe and sends out of order).
 *        The same client code and the same contract checks run against the chosen one.
 * TRADE-OFF  Types check the shape, not the behaviour. Contract tests are extra work, but they
 *        are the only proof that a substitute really behaves the same.
 * SAY IT "A subtype must keep the promises of its interface, not just its shape; contract tests prove it."
 * SEE    apps/portal/src/shared/test/fake-realtime-client.ts, learn/solid/dependency-inversion
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Select } from '@atlas/ui';
import { useId, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { Compare, DemoFrame, LogView, Prose, Toolbar } from '../../components/index.ts';

/**
 * The contract (in words, because types cannot say it):
 * 1. `subscribe` returns a function; after calling it, no more events arrive.
 * 2. Events arrive in the order they were published.
 * 3. `publish` and `subscribe` never throw.
 */
interface EventFeed {
  subscribe(listener: (n: number) => void): () => void;
  publish(n: number): void;
}

/** Keeps the contract. */
function createMemoryFeed(): EventFeed {
  const listeners = new Set<(n: number) => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    publish(n) {
      for (const listener of listeners) listener(n);
    },
  };
}

/** A test double: a different object, but it delegates to a correct feed, so it keeps the contract. */
function createFakeFeed(): EventFeed {
  const inner = createMemoryFeed();
  return {
    subscribe: (listener) => inner.subscribe(listener),
    publish: (n) => inner.publish(n),
  };
}

/** Same shape, compiles fine, but breaks the contract. */
function createBrokenFeed(): EventFeed {
  const listeners: ((n: number) => void)[] = [];
  let held: number | null = null;
  return {
    subscribe(listener) {
      listeners.push(listener);
      // PITFALL: returns a no-op. The caller thinks it unsubscribed; it did not (a leak).
      return () => undefined;
    },
    publish(n) {
      // PITFALL: "optimised" to send pairs, swapped. Order is broken.
      if (held === null) {
        held = n;
        return;
      }
      const first = held;
      held = null;
      for (const listener of listeners) {
        listener(n);
        listener(first);
      }
    },
  };
}

const FACTORIES = {
  memory: { label: 'In-memory feed', create: createMemoryFeed },
  fake: { label: 'Fake feed (tests)', create: createFakeFeed },
  broken: { label: 'Broken feed (same type!)', create: createBrokenFeed },
} as const;
type FeedKind = keyof typeof FACTORIES;

interface CheckResult {
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

/**
 * Contract tests: the same checks for every implementation. In a real repo this is a
 * shared `describe.each` that runs against the real client and the fake.
 */
function runContract(create: () => EventFeed): CheckResult[] {
  const results: CheckResult[] = [];

  const ordered = create();
  const got: number[] = [];
  ordered.subscribe((n) => got.push(n));
  [1, 2, 3, 4].forEach((n) => ordered.publish(n));
  results.push({ name: 'Keeps order', pass: got.join(',') === '1,2,3,4', detail: `received [${got.join(', ')}]` });

  const stoppable = create();
  let after = 0;
  const stop = stoppable.subscribe(() => {
    after += 1;
  });
  stop();
  stoppable.publish(1);
  stoppable.publish(2);
  results.push({ name: 'Unsubscribe stops delivery', pass: after === 0, detail: `${after} events after unsubscribe` });

  return results;
}

function Demo() {
  const selectId = useId();
  const [kind, setKind] = useState<FeedKind>('memory');
  // WHY lazy init + reset on change: a new implementation starts with a fresh feed.
  const [feed, setFeed] = useState<EventFeed>(() => FACTORIES.memory.create());
  const [log, setLog] = useState<string[]>([]);
  const [next, setNext] = useState(1);
  const [stopFn, setStopFn] = useState<(() => void) | null>(null);
  const [checks, setChecks] = useState<CheckResult[] | null>(null);

  const choose = (value: FeedKind) => {
    stopFn?.();
    setKind(value);
    setFeed(FACTORIES[value].create());
    setLog([]);
    setNext(1);
    setStopFn(null);
    setChecks(null);
  };

  // The CLIENT code: identical for every implementation. It only knows EventFeed.
  const subscribe = () => {
    const stop = feed.subscribe((n) => setLog((lines) => [...lines, `widget got event ${n}`]));
    setStopFn(() => stop);
    setLog((lines) => [...lines, 'subscribed']);
  };
  const unsubscribe = () => {
    stopFn?.();
    setStopFn(null);
    setLog((lines) => [...lines, 'unsubscribed (nothing more should arrive)']);
  };
  const publish = () => {
    feed.publish(next);
    setNext(next + 1);
  };

  return (
    <DemoFrame
      title="Swap the implementation"
      instructions="Run the contract checks for each feed. Then subscribe, publish a few events, unsubscribe and publish again. The broken feed has the same TypeScript type but breaks the promises."
    >
      <div className="grid gap-1 sm:max-w-xs">
        <Label htmlFor={selectId}>Implementation</Label>
        <Select<FeedKind>
          id={selectId}
          value={kind}
          onValueChange={choose}
          options={(Object.keys(FACTORIES) as FeedKind[]).map((k) => ({ value: k, label: FACTORIES[k].label }))}
        />
      </div>
      <Toolbar label="Client actions">
        <Button size="sm" onClick={() => setChecks(runContract(FACTORIES[kind].create))}>
          Run contract checks
        </Button>
        <Button size="sm" variant="outline" disabled={stopFn !== null} onClick={subscribe}>
          Subscribe
        </Button>
        <Button size="sm" variant="outline" onClick={publish}>
          Publish event {next}
        </Button>
        <Button size="sm" variant="outline" disabled={stopFn === null} onClick={unsubscribe}>
          Unsubscribe
        </Button>
      </Toolbar>
      {checks ? (
        <ul className="grid gap-1 text-sm" aria-label="Contract checks" aria-live="polite">
          {checks.map((c) => (
            <li key={c.name} className="flex flex-wrap items-center gap-2">
              <Badge tone={c.pass ? 'success' : 'danger'}>{c.pass ? 'pass' : 'fail'}</Badge>
              {c.name} <span className="text-muted-foreground">({c.detail})</span>
            </li>
          ))}
        </ul>
      ) : null}
      <LogView label="What the client saw" lines={log} />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Liskov substitution principle</strong>: if code works with a type, it must keep working with any
        subtype or implementation of it. TypeScript checks the <em>shape</em> (method names and types). It cannot check
        the <em>behaviour</em>: order, errors, cleanup, timing. Those are the contract, and every implementation must
        keep it.
      </p>
      <p>The classic rules, in plain words. A substitute must:</p>
      <ul>
        <li>accept at least every input the original accepts (do not demand more);</li>
        <li>give at least what the original promised (do not return less, or throw new errors);</li>
        <li>keep the same invariants (for example, &quot;unsubscribe really stops delivery&quot;).</li>
      </ul>
      <h3>Where Atlas depends on it</h3>
      <ul>
        <li>
          <code>WebSocketRealtimeClient</code> and <code>FakeRealtimeClient</code> both implement{' '}
          <code>RealtimeClient</code>. Tests are only meaningful if the fake behaves like the real one.
        </li>
        <li>
          Every identity-graph <code>LayoutStrategy</code> (force, radial, dagre) must return a position for every node,
          in node order.
        </li>
        <li>
          The two identity-graph renderers (React Flow in the DOM, and canvas) accept the same{' '}
          <code>GraphRendererProps</code>, so the page swaps them with one prop.
        </li>
      </ul>
      <h3>In React and TypeScript</h3>
      <ul>
        <li>
          A component is a substitute too. If <code>IconButton</code> says it accepts button props, it must pass on{' '}
          <code>disabled</code>, <code>onClick</code> and <code>aria-*</code>. If it drops one, callers break even
          though the types say yes.
        </li>
        <li>
          A TypeScript hole: parameters of methods written as <code>method(x: T)</code> are checked loosely
          (bivariance). An implementation that accepts a <em>narrower</em> parameter can still compile. Writing the
          member as a property, <code>method: (x: T) =&gt; void</code>, makes <code>strictFunctionTypes</code> catch it.
        </li>
      </ul>
      <Compare
        beforeNote="Same type, different promise: the subtype narrows what it accepts and throws. Callers must special-case it."
        before={`interface Store { set(key: string, v: string): void }

class ReadOnlyStore implements Store {
  set() { throw new Error('read only'); } // breaks callers
}

if (store instanceof ReadOnlyStore) { /* special case */ }`}
        afterNote="Split the contract honestly, and prove behaviour with one shared contract test."
        after={`interface ReadableStore { get(key: string): string | undefined }
interface WritableStore extends ReadableStore {
  set(key: string, v: string): void;
}

// a contract test you would add: same checks for every implementation
describe.each([real, fake])('RealtimeClient %#', (make) => {
  it('stops after unsubscribe', () => { /* same checks */ });
});`}
      />
      <p>
        Warning signs of a broken substitution: <code>instanceof</code> checks in callers, methods that throw &quot;not
        supported&quot;, and fakes that are simpler than the contract (for example, a fake that never reorders when the
        real client can).
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'solid/liskov',
  track: 'solid',
  title: 'L: Liskov substitution',
  summary: 'Any implementation must keep the same promises, so callers can swap it without special cases.',
  sayIt: 'A subtype must keep the promises of its interface, not just its shape; contract tests prove it.',
  order: 30,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'The RealtimeClient interface and the WebSocket implementation.',
    },
    {
      path: 'apps/portal/src/shared/test/fake-realtime-client.ts',
      note: 'A substitute that keeps the same contract for tests.',
    },
    {
      path: 'packages/domain/src/batching/scheduler.ts',
      note: 'Scheduler: real and manual implementations are interchangeable.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/layout/types.ts',
      note: 'LayoutStrategy: force, radial and dagre keep one contract.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/renderers/types.ts',
      note: 'GraphRendererProps: the DOM and canvas renderers are swappable.',
    },
  ],
  questions: [
    {
      q: 'Explain the Liskov substitution principle with a front-end example?',
      a: 'It says any implementation of an interface must work wherever the interface is expected. In Atlas the real WebSocket client and the fake test client both implement RealtimeClient. If the fake ignored unsubscribe, tests would pass while the real app leaked listeners. So each implementation must keep the same behaviour, not only the same method names. Then components never need to know which one they got.',
      pocket: 'Same promises, not just same shape: swap without special cases.',
    },
    {
      q: 'TypeScript already checks the interface. Why is that not enough?',
      a: 'TypeScript checks names and types of methods. It does not check order of events, when errors are thrown, or whether cleanup really cleans up. Those rules live in the contract. I write them down in the interface comment and test them with a shared contract test that runs against every implementation. That is the only real proof.',
      pocket: 'Types check shape; contract tests check behaviour.',
    },
    {
      q: 'What are signs that Liskov is broken in a codebase?',
      a: 'Callers that check instanceof or a type flag before calling a method. Methods that throw "not supported" in some implementations. Subclasses that accept less input or return less than the base promised. Test fakes that are much simpler than the real thing. When I see these, I split the interface or fix the implementation.',
      pocket: 'instanceof checks, "not supported" throws, and fakes simpler than the contract.',
    },
    {
      q: 'Can TypeScript let a Liskov break compile?',
      a: 'Yes. Members written with method syntax, like save(x: T), have bivariant parameters. So an implementation that only accepts a narrower type can still compile, and it fails when a caller passes a valid value. If I write the member as a property with a function type, strictFunctionTypes checks it correctly. Types also cannot check behaviour, so I still need contract tests.',
      pocket: 'Method syntax is bivariant; use function-typed properties, and test behaviour.',
    },
  ],
});

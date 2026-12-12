/**
 * WHAT   Lesson: Provider + dependency injection, shown with a small `Clock` service.
 * WHY    Code that reads the real clock, network or socket is hard to test and hard to change.
 *        If the component receives its dependency from a provider, a test (or a demo) can give
 *        it a different one without touching the component.
 * TOPIC  Provider pattern; dependency injection; React context; test doubles.
 * HOW    `ClockContext` carries a `Clock` interface. The demo has a real clock and a fake clock.
 *        A toggle swaps the provider value. The `Greeting` component is identical in both cases.
 *        Atlas does the same with `HttpClient` and `RealtimeClient` in `ClientsProvider`.
 * TRADE-OFF  Context is implicit wiring: you cannot see the dependency in the component's props.
 *        A missing provider is a run-time error, so the hook throws a clear message.
 * SAY IT "Provide dependencies once at the top, read them with a hook, and tests can swap them."
 * SEE    apps/portal/src/shared/api/clients-context.ts, apps/portal/src/shared/test/render.tsx, learn/patterns/repository
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Button, Label, cn } from '@atlas/ui';
import { createContext, use, useId, useMemo, useState, type ReactNode } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, RenderCounter, Toolbar } from '../../components/index.ts';

// ---- The dependency: an interface, a real version and a fake version ----------------------------

interface Clock {
  readonly kind: 'real' | 'fake';
  /** The current hour, 0 to 23. */
  hour(): number;
}

const realClock: Clock = {
  kind: 'real',
  hour: () => new Date().getHours(),
};

/** A fake is a few lines: it returns the hour the test chose. */
function createFakeClock(hour: number): Clock {
  return { kind: 'fake', hour: () => hour };
}

const ClockContext = createContext<Clock | null>(null);

// WHY throw: a component outside the provider would silently use no clock. A loud error is better.
function useClock(): Clock {
  const clock = use(ClockContext);
  if (!clock) throw new Error('useClock must be used inside <ClockContext>');
  return clock;
}

function greetingFor(hour: number): string {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

// ---- The consumer: it never says which clock it has ---------------------------------------------

function Greeting({ onGreet }: { onGreet: (line: string) => void }) {
  const clock = useClock();
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border bg-background p-3">
      {/* We read the time in an event handler, not during render, because time is not pure. */}
      <Button
        size="sm"
        onClick={() => {
          const hour = clock.hour();
          onGreet(`[${clock.kind} clock] hour ${hour}: ${greetingFor(hour)}`);
        }}
      >
        Greet me
      </Button>
      <RenderCounter label="Greeting renders" />
    </div>
  );
}

function Demo() {
  const [useFake, setUseFake] = useState(true);
  const [fakeHour, setFakeHour] = useState(9);
  const [lines, setLines] = useState<readonly string[]>([]);
  const sliderId = useId();

  // WHY a new object only when the hour changes: a new object on every render would make every
  // consumer re-render. In the real app, `ClientsProvider` gets one stable value from bootstrap.
  const fake = useMemo(() => createFakeClock(fakeHour), [fakeHour]);
  const clock: Clock = useFake ? fake : realClock;

  return (
    <DemoFrame
      title="Swap the clock"
      instructions="Press 'Greet me' with the fake clock and move the hour. Then switch to the real clock. The Greeting component has no code change."
    >
      <Toolbar label="Clock implementation">
        <Button
          size="sm"
          variant={useFake ? 'primary' : 'outline'}
          aria-pressed={useFake}
          onClick={() => setUseFake(true)}
        >
          Fake clock
        </Button>
        <Button
          size="sm"
          variant={useFake ? 'outline' : 'primary'}
          aria-pressed={!useFake}
          onClick={() => setUseFake(false)}
        >
          Real clock
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setLines([])}>
          Clear log
        </Button>
      </Toolbar>

      <div className={cn('grid gap-1', !useFake && 'opacity-60')}>
        <Label htmlFor={sliderId}>Fake hour: {fakeHour}</Label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={23}
          value={fakeHour}
          disabled={!useFake}
          onChange={(e) => setFakeHour(Number(e.target.value))}
        />
      </div>

      <ClockContext value={clock}>
        <GreetingArea>
          <Greeting onGreet={(line) => setLines((l) => [...l, line])} />
        </GreetingArea>
      </ClockContext>

      <LogView label="Greetings" lines={lines} empty="Press Greet me." />
    </DemoFrame>
  );
}

/** A plain layout wrapper, to show that the provider can sit far above the consumer. */
function GreetingArea({ children }: { children: ReactNode }) {
  return <div className="grid gap-2">{children}</div>;
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Dependency injection</strong> means a piece of code receives what it needs instead of creating it. In
        React, the usual tool is a <strong>provider</strong>: a context that holds the dependency near the top, and a
        hook that reads it anywhere below.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>ClientsProvider</code> puts the <code>HttpClient</code> and the <code>RealtimeClient</code> into{' '}
          <code>ClientsContext</code>.
        </li>
        <li>
          Features call <code>useHttpClient()</code> or <code>useRealtimeClient()</code>. They never import a singleton
          and never call <code>new WebSocket</code>.
        </li>
        <li>
          Tests build the same tree with <code>renderWithProviders</code>, but the realtime client is a{' '}
          <code>FakeRealtimeClient</code>. A test can call <code>emit</code> and <code>setStatus</code> to act as the
          server.
        </li>
        <li>
          The clients are never replaced with <code>vi.mock</code>. The seam is a normal value in the tree.
        </li>
        <li>
          Injection does not always need context. <code>CopilotPanel</code> takes an <code>engine</code> prop of type{' '}
          <code>CopilotEngine</code>, with the local parser engine as the default. Props are the simplest injection when
          only one component needs the dependency. (The co-pilot page test still uses <code>vi.mock</code> to speed up
          the engine, because it renders the whole page, where it cannot reach the prop.)
        </li>
      </ul>
      <Compare
        beforeNote="The component creates its own dependency. A test must mock modules or wait for the real thing."
        before={`function Greeting() {
  const hour = new Date().getHours(); // real clock, always
  return <p>{greetingFor(hour)}</p>;
}
// test: vi.useFakeTimers() + setSystemTime(...) everywhere`}
        afterNote="The component asks for a Clock. The provider decides which one."
        after={`function Greeting() {
  const clock = useClock();
  return <p>{greetingFor(clock.hour())}</p>;
}
// test
render(
  <ClockContext value={createFakeClock(9)}><Greeting /></ClockContext>
);`}
      />
      <CodeBlock
        title="How an Atlas test injects a fake (shape only)"
        code={`const realtime = new FakeRealtimeClient();
const context = { ...createAppContext(config), realtime };
render(<AppProviders context={context}>{ui}</AppProviders>);

realtime.setStatus('reconnecting');   // act as the server
realtime.emit('events', { id: 'e1' });`}
      />
      <p>
        <strong>Pitfall:</strong> pass a stable value to the provider. If you write{' '}
        <code>{'<ClockContext value={{ ... }}>'}</code> with a new object on each render, every consumer re-renders each
        time. Create the value once, or memoize it.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/provider-di',
  track: 'patterns',
  title: 'Provider and dependency injection',
  summary: 'Pass services through context, so the same component works with a real or a fake dependency.',
  sayIt: 'Provide dependencies once at the top, read them with a hook, and tests can swap them.',
  order: 120,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/api/clients-context.ts',
      note: 'ClientsContext, useHttpClient and useRealtimeClient (throws without a provider).',
    },
    { path: 'apps/portal/src/shared/api/ClientsProvider.tsx', note: 'The one place that puts the clients in context.' },
    {
      path: 'apps/portal/src/shared/test/render.tsx',
      note: 'renderWithProviders builds the same tree with injected fakes.',
    },
    {
      path: 'apps/portal/src/shared/test/fake-realtime-client.ts',
      note: 'A fake that tests drive with emit and setStatus.',
    },
    {
      path: 'apps/portal/src/features/copilot/components/CopilotPanel.tsx',
      note: 'Injection by prop: the engine is a parameter with a default.',
    },
  ],
  questions: [
    {
      q: 'What is dependency injection, and how do you do it in React?',
      a: 'Dependency injection means a component receives its services instead of creating or importing them. In React the common way is context: a provider puts the service in the tree and a custom hook reads it. The component only knows the interface. In Atlas, ClientsProvider supplies the HttpClient and RealtimeClient this way.',
      pocket: 'Provide a service by context, read it with a hook.',
    },
    {
      q: 'How does this help with testing?',
      a: 'A test renders the same component inside a provider with a fake service. There is no network, no real clock and no module mocking. The test can control the fake, for example by emitting a socket message on demand. This makes tests fast, stable and close to real use.',
      pocket: 'Render with a fake provider value; no module mocks.',
    },
    {
      q: 'What are the risks of using context for dependencies?',
      a: 'The dependency is hidden, because it does not appear in the props. A missing provider only fails at run time, so I make the hook throw a clear error. Also, if the provider value changes on every render, all consumers re-render. I keep the value stable, and I keep fast-changing state out of the same context.',
      pocket: 'Hidden wiring and re-renders; throw on a missing provider and keep the value stable.',
    },
    {
      q: 'Props or context for passing a dependency?',
      a: 'Props are explicit and best when only one or two levels need the service. Context is better when many components at different depths need it, like an HTTP client. I avoid putting everything in context because it makes the data flow harder to follow. I choose by depth and by how many consumers there are.',
      pocket: 'Props for near, context for many and deep.',
    },
  ],
});

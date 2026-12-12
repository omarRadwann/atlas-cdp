/**
 * WHAT   Lesson: the Dependency inversion principle: features depend on `HttpClient` and
 *        `RealtimeClient` interfaces, never on `fetch` or `WebSocket` directly.
 * WHY    It is the reason Atlas can run on a mock back end, run fast tests without a network,
 *        and switch to a real API by changing one base URL.
 * TOPIC  SOLID: D (dependency inversion); interfaces owned by the consumer; injection.
 * HOW    A small "save note" feature depends on a `NotesGateway` interface it owns. The demo
 *        injects one of three implementations (fast in-memory, slow simulated network, failing
 *        network) and the feature code does not change. A "Run the test" button runs a tiny
 *        test that injects a fake and checks the result, without any network.
 * TRADE-OFF  An interface plus an injection point is more code than calling `fetch` inline.
 *        It pays off as soon as you have tests or a second environment.
 * SAY IT "High-level code owns the interface and low-level code implements it, so we swap the network without touching features."
 * SEE    apps/portal/src/shared/api/http-client.ts, learn/patterns/provider-di, learn/solid/liskov
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Input, Label, Select } from '@atlas/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { Compare, DemoFrame, LogView, Prose, Toolbar } from '../../components/index.ts';

// ---------- High-level policy: the feature owns this interface ----------

/** What the feature needs. It says nothing about HTTP, JSON or URLs. */
interface NotesGateway {
  save(text: string, signal: AbortSignal): Promise<{ id: string; savedText: string }>;
}

/** The feature logic. Pure of transport: it only calls the interface. */
async function saveNote(gateway: NotesGateway, text: string, signal: AbortSignal): Promise<string> {
  const clean = text.trim();
  if (clean === '') throw new Error('A note cannot be empty.');
  const result = await gateway.save(clean, signal);
  return `Saved as ${result.id}: "${result.savedText}"`;
}

// ---------- Low-level details: implementations of the interface ----------

/** Waits `ms`, but stops early if the signal aborts (so unmount cancels cleanly). */
function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });
}

let counter = 0;
const nextId = () => `note_${++counter}`;

const GATEWAYS = {
  memory: {
    label: 'In-memory (instant)',
    create: (): NotesGateway => ({ save: (text) => Promise.resolve({ id: nextId(), savedText: text }) }),
  },
  slow: {
    label: 'Simulated network (900 ms)',
    create: (): NotesGateway => ({
      save: async (text, signal) => {
        await wait(900, signal);
        return { id: nextId(), savedText: text };
      },
    }),
  },
  failing: {
    label: 'Simulated network that fails',
    create: (): NotesGateway => ({
      save: async (_text, signal) => {
        await wait(400, signal);
        throw new Error('Simulated 503: service unavailable.');
      },
    }),
  },
} as const;
type GatewayKind = keyof typeof GATEWAYS;

/** A tiny "test" that injects a fake gateway. No network, no React, instant. */
async function runTest(): Promise<string[]> {
  const calls: string[] = [];
  const fake: NotesGateway = {
    save: (text) => {
      calls.push(text);
      return Promise.resolve({ id: 'fake_1', savedText: text });
    },
  };
  const controller = new AbortController();
  const lines: string[] = [];
  const message = await saveNote(fake, '  hello  ', controller.signal);
  lines.push(`expect(fake was called with "hello"): ${calls[0] === 'hello' ? 'pass' : 'fail'}`);
  lines.push(`expect(message): ${message === 'Saved as fake_1: "hello"' ? 'pass' : 'fail'}`);
  try {
    await saveNote(fake, '   ', controller.signal);
    lines.push('expect(empty note to throw): fail');
  } catch {
    lines.push('expect(empty note to throw): pass');
  }
  lines.push(`fake.save calls: ${calls.length} (no request ever left the page)`);
  return lines;
}

function Demo() {
  const id = useId();
  const [kind, setKind] = useState<GatewayKind>('memory');
  const [text, setText] = useState('Call Fatima about the Doha segment');
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const [log, setLog] = useState<string[]>([]);
  const [testLines, setTestLines] = useState<string[]>([]);
  // WHY a ref: the controller is only used in handlers and cleanup, never shown on screen.
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      controllerRef.current?.abort();
    },
    [],
  );

  const onSave = () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('saving');
    // The SAME feature call for every implementation. Only the injected gateway differs.
    saveNote(GATEWAYS[kind].create(), text, controller.signal).then(
      (message) => {
        setStatus('done');
        setLog((lines) => [...lines, `[${GATEWAYS[kind].label}] ${message}`]);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setStatus('error');
        const message = error instanceof Error ? error.message : 'Unknown error';
        setLog((lines) => [...lines, `[${GATEWAYS[kind].label}] error: ${message}`]);
      },
    );
  };

  return (
    <DemoFrame
      title="Inject the dependency"
      instructions="Pick an implementation and save. The feature code is identical each time. Then run the test: it injects a fake and needs no network."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={`${id}-impl`}>Injected NotesGateway</Label>
          <Select<GatewayKind>
            id={`${id}-impl`}
            value={kind}
            onValueChange={setKind}
            options={(Object.keys(GATEWAYS) as GatewayKind[]).map((k) => ({ value: k, label: GATEWAYS[k].label }))}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-text`}>Note</Label>
          <Input id={`${id}-text`} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      </div>
      <Toolbar label="Actions">
        <Button size="sm" loading={status === 'saving'} onClick={onSave}>
          Save note
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void runTest().then(setTestLines);
          }}
        >
          Run the test (fake gateway)
        </Button>
        <span aria-live="polite">
          <Badge tone={status === 'error' ? 'danger' : status === 'done' ? 'success' : 'neutral'}>{status}</Badge>
        </span>
      </Toolbar>
      <div className="grid gap-3 md:grid-cols-2">
        <LogView label="Feature log" lines={log} />
        <LogView label="Test output" lines={testLines} empty="Press 'Run the test'." />
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Dependency inversion principle</strong> has two parts. High-level code (features, business rules)
        should not depend on low-level code (fetch, WebSocket, localStorage); both should depend on an{' '}
        <strong>abstraction</strong>. And the abstraction belongs to the high-level side: the feature says what it
        needs, and the low-level code adapts to that.
      </p>
      <h3>How Atlas does it</h3>
      <ul>
        <li>
          Features call <code>HttpClient</code> and <code>RealtimeClient</code> interfaces. Only{' '}
          <code>FetchHttpClient</code> knows about <code>fetch</code>; only <code>WebSocketRealtimeClient</code> knows
          about <code>WebSocket</code>. Honest note: these interfaces live in the shared layer next to their main
          implementation, not inside each feature. The direction still holds: features never import the concrete class.
        </li>
        <li>
          The clients are injected by context (<code>ClientsProvider</code>). Tests inject a{' '}
          <code>FakeRealtimeClient</code> through the same door.
        </li>
        <li>
          The clearest case: the pure domain package owns the <code>Scheduler</code> interface, and the portal
          implements it with <code>setTimeout</code> and <code>requestAnimationFrame</code> in{' '}
          <code>shared/realtime/schedulers.ts</code>. The high-level code owns the abstraction; the browser detail plugs
          in from outside. Tests pass a manual scheduler and move time by hand.
        </li>
        <li>
          The co-pilot feature owns its <code>CopilotEngine</code> interface. The UI depends on it, and the local parser
          engine implements it.
        </li>
      </ul>
      <Compare
        beforeNote="The component depends on fetch, the URL format and JSON. Tests must mock the global fetch; a new back end means editing every feature."
        before={`function SaveNoteButton({ text }) {
  const save = async () => {
    const res = await fetch('https://api.example.test/notes', {
      method: 'POST', body: JSON.stringify({ text }),
    });
    setMessage((await res.json()).id);
  };
}`}
        afterNote="The feature owns a small interface; the transport implements it and is injected."
        after={`interface NotesGateway {
  save(text: string, signal: AbortSignal): Promise<Note>;
}
function SaveNoteButton({ text }) {
  const gateway = useNotesGateway(); // from context
  const save = () => saveNote(gateway, text, signal);
}
// test: render with <NotesProvider value={fakeGateway}>`}
      />
      <p>
        Dependency inversion is the principle; dependency <em>injection</em> (props, context, constructor arguments) is
        one way to do it. The Provider pattern lesson shows the injection part in detail.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'solid/dependency-inversion',
  track: 'solid',
  title: 'D: Dependency inversion',
  summary:
    'Features depend on interfaces they own (HttpClient, RealtimeClient); the transport is injected and swappable.',
  sayIt:
    'High-level code owns the interface and low-level code implements it, so we swap the network without touching features.',
  order: 50,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'The HttpClient interface and the fetch implementation.',
    },
    {
      path: 'apps/portal/src/shared/api/clients-context.ts',
      note: 'Clients are injected by context; features never create them.',
    },
    {
      path: 'apps/portal/src/shared/test/render.tsx',
      note: 'Tests inject a FakeRealtimeClient through the same context.',
    },
    {
      path: 'packages/domain/src/batching/scheduler.ts',
      note: 'The domain owns the Scheduler interface (and a manual one for tests).',
    },
    {
      path: 'apps/portal/src/shared/realtime/schedulers.ts',
      note: 'The browser implementations of Scheduler, plugged in by the app.',
    },
    {
      path: 'apps/portal/src/features/copilot/engine/types.ts',
      note: 'CopilotEngine: an interface owned by the feature that uses it.',
    },
  ],
  questions: [
    {
      q: 'What is the dependency inversion principle?',
      a: 'High-level code, like a feature, should not depend on low-level details, like fetch or WebSocket. Both depend on an abstraction, usually an interface. The important part is that the feature owns that interface and describes what it needs. The low-level code then implements it. This lets me swap the transport, for example a mock back end or a fake in tests, without touching the feature.',
      pocket: 'Features own interfaces; details implement them.',
    },
    {
      q: 'What is the difference between dependency inversion and dependency injection?',
      a: 'Dependency inversion is the design rule about the direction of dependencies. Dependency injection is a technique: you pass the dependency in from outside instead of creating it inside. In React I inject with props or context; in plain code with function or constructor arguments. You can inject without inverting, but injection is the usual way to apply inversion.',
      pocket: 'Inversion is the rule; injection is how you deliver the dependency.',
    },
    {
      q: 'How does this make Atlas easier to test?',
      a: 'Because features only know the HttpClient and RealtimeClient interfaces, tests can pass fakes through the same context the app uses. No test has to vi.mock the client modules. The fake realtime client lets a test emit events and change the connection status directly. HTTP calls go to the mock back end through MSW. And because the domain batcher takes a Scheduler, tests move time by hand and stay fast and deterministic.',
      pocket: 'Inject fakes through the same door; no module mocking.',
    },
  ],
});

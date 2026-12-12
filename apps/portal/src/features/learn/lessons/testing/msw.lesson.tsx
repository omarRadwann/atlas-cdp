/**
 * WHAT   Lesson: Mock Service Worker (MSW) handlers, runtime overrides, and one set of handlers
 *        shared by the browser and by tests.
 * WHY    Atlas has no real back end. MSW answers `fetch` calls, so the app code and the tests
 *        both run against the same fake API and never know the difference.
 * TOPIC  MSW: `http`, `HttpResponse`, `server.use` overrides, `getResponse`.
 * HOW    The demo builds real MSW handlers for an invented `/api/demo-customers` endpoint.
 *        "Send request" asks MSW's `getResponse(handlers, request)` for the answer without any
 *        worker. The toggles add runtime overrides in front of the defaults, like `server.use`.
 * TRADE-OFF  Mocks can drift from the real API. We keep the handlers in one package and share
 *        types with the app, so drift shows up as a type error.
 * SAY IT "Mock the network, not your own code: the same handlers serve the browser and the tests."
 * SEE    packages/mock-server/src/handlers.ts, packages/mock-server/src/node.ts, packages/mock-server/src/browser.ts, apps/portal/src/test/setup.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Select, Switch } from '@atlas/ui';
import { delay, getResponse, http, HttpResponse, type AnyHandler, type RequestHandler } from 'msw';
import { useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Toolbar } from '../../components/index.ts';

interface DemoCustomer {
  readonly id: number;
  readonly name: string;
  readonly plan: string;
}

// Invented data, only for this lesson.
const CUSTOMERS: readonly DemoCustomer[] = [
  { id: 1, name: 'Ana Silva', plan: 'Pro' },
  { id: 2, name: 'Omar Haddad', plan: 'Free' },
  { id: 3, name: 'Mei Tanaka', plan: 'Team' },
];

interface Overrides {
  readonly error: boolean;
  readonly empty: boolean;
  readonly slow: boolean;
}

const SLOW_MS = 700;

/**
 * Builds the handler list. Overrides come FIRST, like `server.use(...)` which puts new handlers
 * in front of the defaults. `hit` records which handler answered, so the demo can show it.
 * WHY a function: the demo rebuilds the list on each click from the toggles.
 */
function buildHandlers(overrides: Overrides, hit: (label: string) => void): AnyHandler[] {
  const override: AnyHandler[] = [];
  if (overrides.error) {
    override.push(
      http.get('*/api/demo-customers', () => {
        hit('override: 500 error');
        return HttpResponse.json({ message: 'Internal error' }, { status: 500 });
      }),
    );
  }
  if (overrides.empty) {
    override.push(
      http.get('*/api/demo-customers', () => {
        hit('override: empty list');
        return HttpResponse.json([]);
      }),
    );
  }
  if (overrides.slow) {
    override.push(
      http.get('*/api/demo-customers', async () => {
        hit('override: slow (waits, then falls through)');
        await delay(SLOW_MS);
        // WHY return nothing: a resolver that returns undefined passes the request to the NEXT handler.
        return undefined;
      }),
    );
  }
  const defaults: AnyHandler[] = [
    http.get('*/api/demo-customers', () => {
      hit('default: list');
      return HttpResponse.json(CUSTOMERS);
    }),
    http.get('*/api/demo-customers/:id', ({ params }) => {
      hit('default: one customer');
      const found = CUSTOMERS.find((c) => String(c.id) === params.id);
      return found ? HttpResponse.json(found) : HttpResponse.json({ message: 'Not found' }, { status: 404 });
    }),
  ];
  return [...override, ...defaults];
}

interface Outcome {
  readonly line: string;
  readonly body: string;
}

/**
 * Sends a request through MSW without a worker or a network.
 * WHY getResponse: it is the function MSW itself uses to find a handler for a request.
 */
async function send(path: string, overrides: Overrides): Promise<Outcome> {
  const hits: string[] = [];
  const handlers = buildHandlers(overrides, (label) => hits.push(label));
  const started = performance.now();
  try {
    const request = new Request(`http://localhost${path}`);
    // The handlers are RequestHandler instances; AnyHandler also allows WebSocket handlers, so we narrow.
    const httpHandlers = handlers.filter((h): h is RequestHandler => 'predicate' in h);
    const response = await getResponse(httpHandlers, request);
    const ms = Math.round(performance.now() - started);
    const answeredBy = hits.at(-1) ?? 'none';
    if (!response) {
      // No handler matched. In tests this is the "unhandled request" error.
      return { line: `GET ${path} -> no handler matched (${String(ms)} ms)`, body: 'Unhandled request. Atlas tests fail on this (onUnhandledFrame: error).' };
    }
    const text = await response.text();
    return { line: `GET ${path} -> ${String(response.status)} (${String(ms)} ms), answered by ${answeredBy}`, body: text };
  } catch (error) {
    return { line: `GET ${path} -> failed`, body: error instanceof Error ? error.message : 'Unknown error' };
  }
}

type PathChoice = '/api/demo-customers' | '/api/demo-customers/2' | '/api/demo-customers/99' | '/api/unknown';
const PATH_OPTIONS: readonly { value: PathChoice; label: string }[] = [
  { value: '/api/demo-customers', label: 'GET /api/demo-customers' },
  { value: '/api/demo-customers/2', label: 'GET /api/demo-customers/2' },
  { value: '/api/demo-customers/99', label: 'GET /api/demo-customers/99' },
  { value: '/api/unknown', label: 'GET /api/unknown (no handler)' },
];

function Demo() {
  const [overrides, setOverrides] = useState<Overrides>({ error: false, empty: false, slow: false });
  const [path, setPath] = useState<PathChoice>('/api/demo-customers');
  const [sending, setSending] = useState(false);
  const [last, setLast] = useState<Outcome | null>(null);
  const [log, setLog] = useState<readonly string[]>([]);

  const active = (Object.keys(overrides) as (keyof Overrides)[]).filter((k) => overrides[k]);

  const sendRequest = async () => {
    setSending(true);
    const outcome = await send(path, overrides);
    setLast(outcome);
    setLog((prev) => [...prev, outcome.line]);
    setSending(false);
  };

  const toggle = (key: keyof Overrides, id: string, label: string, hint: string) => (
    <div className="flex items-center gap-2">
      <Switch
        id={id}
        checked={overrides[key]}
        onCheckedChange={(checked) => {
          setOverrides((prev) => ({ ...prev, [key]: checked }));
        }}
      />
      <Label htmlFor={id}>
        {label} <span className="text-xs text-muted-foreground">{hint}</span>
      </Label>
    </div>
  );

  return (
    <DemoFrame
      title="Handlers and runtime overrides"
      instructions="Send a request with no overrides. Then turn one on and send again. Overrides sit in front of the defaults, like server.use in a test."
    >
      <div className="grid gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Runtime overrides (simulated server.use). Order in the list: error, empty, slow, then defaults.
        </span>
        {toggle('error', 'msw-error', 'Return 500', '(error path)')}
        {toggle('empty', 'msw-empty', 'Return an empty list', '(empty state)')}
        {toggle('slow', 'msw-slow', `Slow response (${String(SLOW_MS)} ms)`, '(loading state)')}
        <p className="text-xs text-muted-foreground">
          Active: {active.length === 0 ? 'none, only default handlers' : active.join(', ')}. The first handler that
          returns a response wins.
        </p>
      </div>

      <Toolbar label="Request">
        <div className="min-w-64">
          <Select<PathChoice>
            aria-label="Request URL"
            options={PATH_OPTIONS}
            value={path}
            onValueChange={setPath}
          />
        </div>
        <Button
          loading={sending}
          onClick={() => {
            void sendRequest();
          }}
        >
          Send request
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setLog([]);
            setLast(null);
          }}
        >
          Clear
        </Button>
      </Toolbar>

      <div className="grid gap-1" aria-live="polite">
        <span className="text-xs font-medium text-muted-foreground">Last response</span>
        {last === null ? (
          <p className="rounded-md border bg-muted p-2 text-xs text-muted-foreground">No request sent yet.</p>
        ) : (
          <div className="grid gap-1 rounded-md border bg-muted p-2">
            <Badge tone="outline">{last.line}</Badge>
            <pre dir="ltr" className="overflow-x-auto whitespace-pre-wrap text-start font-mono text-xs">
              {last.body}
            </pre>
          </div>
        )}
      </div>

      <LogView label="Request log" lines={log} empty="Send a request to see it here." />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>MSW</strong> (Mock Service Worker) answers network requests with mock responses. Your app still calls{' '}
        <code>fetch('/api/customers')</code>. MSW catches the call and returns the response from a handler. The app
        code is not changed and nothing inside it is mocked.
      </p>
      <h3>One set of handlers, two runtimes</h3>
      <ul>
        <li>
          <code>handlers.ts</code> collects every handler. Each feature adds its own{' '}
          <code>src/&lt;name&gt;/handlers.ts</code>, found by a glob, so no central file changes.
        </li>
        <li>
          <code>browser.ts</code> uses <code>setupWorker</code>: a service worker answers the real app in the browser.
        </li>
        <li>
          <code>node.ts</code> uses <code>setupServer</code>: it patches <code>fetch</code> inside Vitest. The setup
          file starts it, fails on unhandled requests, and resets overrides after each test.
        </li>
      </ul>
      <CodeBlock
        title="A handler (the same shape as the demo above)"
        code={`import { http, HttpResponse } from 'msw';

export const handlers = [
  http.get('*/api/customers', () => HttpResponse.json(customers)),
];`}
      />
      <h3>Overrides in a test</h3>
      <p>
        A test often needs a case the defaults do not show: an error or an empty list.{' '}
        <code>server.use(...)</code> puts a handler in front of the defaults for that one test.{' '}
        <code>server.resetHandlers()</code> in <code>afterEach</code> removes it, so tests do not affect each other.
      </p>
      <Compare
        beforeNote="Mocking fetch or the API module by hand. The real request code (URL, headers, parsing) is never run."
        before={`vi.spyOn(globalThis, 'fetch').mockResolvedValue(
  new Response('[]'),
);`}
        afterNote="The request goes through the real client. Only the network edge is replaced, for this test only."
        after={`server.use(
  http.get('*/api/customers', () => HttpResponse.json([])),
);
render(<CustomersPage />);
expect(await screen.findByText('No customers')).toBeVisible();`}
      />
      <p>
        The demo uses <code>getResponse(handlers, request)</code>. It is the function MSW uses inside to pick a
        handler, so you can see the resolution without a worker. A resolver that returns nothing passes the request on to
        the next handler. The "slow" override uses this: it waits, then lets the default answer.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'testing/msw',
  track: 'testing',
  title: 'MSW: mock the network, not the code',
  summary: 'Handlers with http and HttpResponse, runtime overrides like server.use, and one handler set shared by the browser and Node.',
  sayIt: 'Mock the network, not your own code: the same handlers serve the browser and the tests.',
  order: 30,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/mock-server/src/handlers.ts', note: 'Collects every feature handler by file convention.' },
    { path: 'packages/mock-server/src/node.ts', note: 'setupServer: the same handlers in Vitest.' },
    { path: 'packages/mock-server/src/browser.ts', note: 'setupWorker: the same handlers in the browser.' },
    { path: 'apps/portal/src/test/setup.ts', note: 'Starts the server, errors on unhandled requests, resets overrides after each test.' },
  ],
  questions: [
    {
      q: 'Why use MSW instead of mocking fetch or axios in each test?',
      a: 'With MSW the app code runs for real: the URL, the headers and the response parsing. Only the network edge is replaced. The same handlers can run in the browser, in unit tests and in e2e tests, so they do not disagree. Mocking fetch by hand tests your mock more than your code, and it breaks when you change the HTTP client.',
      pocket: 'It mocks at the network edge, so real code runs and handlers are shared.',
    },
    {
      q: 'How do you test an error state or an empty state with MSW?',
      a: 'I keep happy-path defaults, then override for one test with server.use. For example, I add a handler that returns HttpResponse.json with status 500. New handlers go in front of the defaults, so they win. After each test I call server.resetHandlers, so the override does not leak into the next test.',
      pocket: 'server.use for one test, resetHandlers in afterEach.',
    },
    {
      q: 'What happens when a request has no handler?',
      a: 'You choose with the onUnhandledFrame option. In MSW 3 it covers HTTP requests and WebSocket traffic; MSW 2 called it onUnhandledRequest. Atlas sets it to error in tests, so a forgotten handler fails the test with a clear message. The other choices are warn and bypass, which can let a request reach the real network and make tests slow or flaky.',
      pocket: 'Atlas errors on unhandled requests, so nothing hits a real network by accident.',
    },
    {
      q: 'What is the difference between setupWorker and setupServer?',
      a: 'setupWorker registers a service worker in the browser and answers real requests there. setupServer patches fetch and similar APIs inside Node, so it works in Vitest and jsdom. They take the same handlers. The small difference is how interception works, so Atlas also has an e2e test for the browser path.',
      pocket: 'Worker for the browser, server for Node; same handlers.',
    },
  ],
});

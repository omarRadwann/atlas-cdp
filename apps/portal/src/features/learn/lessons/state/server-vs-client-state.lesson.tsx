/**
 * WHAT   Lesson: server state and client state are different things, and need different tools.
 * WHY    Most "state management" bugs come from keeping server data in the wrong place
 *        (copied into useState, or into a global store). Atlas gives each kind of state one home.
 * TOPIC  TanStack Query: caching, request de-duplication, staleness, refetch; the state-homes table.
 * HOW    The demo has a simulated in-memory "server" with a delay and a request counter.
 *        Three widgets need the same data. One mode uses `useEffect` + `useState` in every widget.
 *        The other mode uses `useQuery` with one shared key. You watch the request count.
 * TRADE-OFF  A query library is one more dependency to learn. We accept it because writing the
 *        cache, de-duplication, retry and cancellation by hand is slower and buggier.
 * SAY IT "Server state is a cache of data we do not own, so we use a cache tool, not useState."
 * SEE    apps/portal/src/app/query-client.ts, apps/portal/src/shared/api/query-keys.ts, docs/ARCHITECTURE.md
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button } from '@atlas/ui';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

interface Summary {
  readonly customers: number;
  /** The number of the request that produced this data. It proves which response you see. */
  readonly servedBy: number;
}

const SERVER_DELAY_MS = 700;

/**
 * A tiny simulated server. It lives in memory, answers after a delay, and counts requests.
 * WHY: the lesson is about how the client asks, so we need an honest counter we control.
 */
function createFakeServer() {
  let requests = 0;
  const listeners = new Set<() => void>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    getRequests: () => requests,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    fetchSummary: (): Promise<Summary> => {
      requests += 1;
      const servedBy = requests;
      notify();
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          resolve({ customers: 1200 + servedBy, servedBy });
        }, SERVER_DELAY_MS);
        timers.add(timer);
      });
    },
    reset: () => {
      requests = 0;
      notify();
    },
    /** Clears pending answers when the demo unmounts. */
    cancelAll: () => {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}
type FakeServer = ReturnType<typeof createFakeServer>;

const WIDGETS = ['Header badge', 'Sidebar total', 'Chart title'] as const;

/** Mode 1: each widget fetches by itself with useEffect and keeps the answer in useState. */
function EffectWidget({ name, server, reloadKey }: { name: string; server: FakeServer; reloadKey: number }) {
  const [data, setData] = useState<Summary | undefined>(undefined);
  useEffect(() => {
    // WHY ignore flag: if the component changes or unmounts, a late answer must be dropped.
    let ignore = false;
    void server.fetchSummary().then((result) => {
      if (!ignore) setData(result);
    });
    return () => {
      ignore = true;
    };
  }, [server, reloadKey]);
  return (
    <li className="grid gap-1 rounded-md border bg-background p-2 text-sm">
      <strong>{name}</strong>
      <span>{data ? `${data.customers} customers (response #${data.servedBy})` : 'Loading...'}</span>
      <span className="text-xs text-muted-foreground">Own useState copy. No cache.</span>
    </li>
  );
}

/** Mode 2: each widget asks for the same key. The cache is shared. */
function QueryWidget({ name, server }: { name: string; server: FakeServer }) {
  const query = useQuery({
    // WHY one key: the same key means one cache entry and one in-flight request.
    queryKey: ['customers', 'summary'],
    queryFn: () => server.fetchSummary(),
    staleTime: 5000,
  });
  return (
    <li className="grid gap-1 rounded-md border bg-background p-2 text-sm">
      <strong>{name}</strong>
      <span>{query.data ? `${query.data.customers} customers (response #${query.data.servedBy})` : 'Loading...'}</span>
      <span className="flex flex-wrap gap-1">
        <Badge tone={query.isFetching ? 'warning' : 'outline'}>{query.isFetching ? 'fetching' : 'idle'}</Badge>
        <Badge tone={query.isStale ? 'danger' : 'success'}>{query.isStale ? 'stale' : 'fresh'}</Badge>
      </span>
    </li>
  );
}

function RequestCount({ server }: { server: FakeServer }) {
  const count = useSyncExternalStore(server.subscribe, server.getRequests);
  return (
    <div aria-live="polite">
      <Stat label="Requests to the simulated server" value={count} />
    </div>
  );
}

type Mode = 'effect' | 'query';

function Demo() {
  const [server] = useState(createFakeServer);
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  const [mode, setMode] = useState<Mode>('effect');
  const [shown, setShown] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  // WHY cleanup: pending simulated answers must not fire after the demo is gone.
  useEffect(() => () => server.cancelAll(), [server]);

  const reset = (next: Mode) => {
    server.cancelAll();
    server.reset();
    queryClient.clear();
    setReloadKey(0);
    setShown(true);
    setMode(next);
  };

  return (
    <DemoFrame
      title="Three widgets, one piece of data"
      instructions="Mount the widgets in each mode and watch the request count. In dev, Strict Mode runs effects twice, so the effect mode can show double. Then hide and show the widgets again."
    >
      <Toolbar label="Mode">
        <Button
          size="sm"
          variant={mode === 'effect' ? 'primary' : 'outline'}
          aria-pressed={mode === 'effect'}
          onClick={() => reset('effect')}
        >
          useEffect + useState
        </Button>
        <Button
          size="sm"
          variant={mode === 'query' ? 'primary' : 'outline'}
          aria-pressed={mode === 'query'}
          onClick={() => reset('query')}
        >
          TanStack Query
        </Button>
      </Toolbar>
      <Toolbar label="Actions">
        <Button size="sm" variant="secondary" onClick={() => setShown((s) => !s)}>
          {shown ? 'Hide widgets (unmount)' : 'Show widgets (mount)'}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={!shown}
          onClick={() => {
            if (mode === 'effect') setReloadKey((k) => k + 1);
            else void queryClient.invalidateQueries({ queryKey: ['customers', 'summary'] });
          }}
        >
          Refetch
        </Button>
        <Button size="sm" variant="ghost" onClick={() => reset(mode)}>
          Reset counter and cache
        </Button>
      </Toolbar>
      <RequestCount server={server} />
      {shown ? (
        mode === 'effect' ? (
          <ul className="grid gap-2 md:grid-cols-3" aria-label="Widgets using useEffect">
            {WIDGETS.map((name) => (
              <EffectWidget key={name} name={name} server={server} reloadKey={reloadKey} />
            ))}
          </ul>
        ) : (
          <QueryClientProvider client={queryClient}>
            <ul className="grid gap-2 md:grid-cols-3" aria-label="Widgets using TanStack Query">
              {WIDGETS.map((name) => (
                <QueryWidget key={name} name={name} server={server} />
              ))}
            </ul>
          </QueryClientProvider>
        )
      ) : (
        <p className="text-sm text-muted-foreground">
          Widgets are unmounted. Show them again: with Query inside the 5 second fresh window, the data appears at once
          with no new request. With useEffect, every mount asks again.
        </p>
      )}
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Server state</strong> is data that lives on a server. We only hold a copy, and the copy can be old.{' '}
        <strong>Client state</strong> is data that only exists in the browser, such as an open menu. They need different
        tools. Server state needs caching, loading and error flags, retries, de-duplication and refetching. Client state
        needs none of that.
      </p>
      <h3>Where each kind lives in Atlas (ARCHITECTURE.md section 6)</h3>
      <ul>
        <li>
          <strong>Server state</strong> (customer list, segment count): TanStack Query. It is a cache of data we do not
          own.
        </li>
        <li>
          <strong>URL state</strong> (search text, page, filters): search params. Shareable, survives refresh.
        </li>
        <li>
          <strong>Global client state</strong> (session, role, flags, toasts): Redux Toolkit.
        </li>
        <li>
          <strong>Feature interactive state</strong> (canvas nodes, rule tree): Zustand.
        </li>
        <li>
          <strong>Form state</strong>: react-hook-form. <strong>Local state</strong>: <code>useState</code>.
        </li>
        <li>
          <strong>Derived state</strong>: computed during render. Never stored.
        </li>
      </ul>
      <h3>How Atlas uses it</h3>
      <p>
        <code>createQueryClient</code> sets <code>staleTime</code> to 30 seconds and a retry rule. Each feature writes a
        key factory such as <code>customerKeys.infinite(filters)</code> or <code>customerKeys.detail(id)</code>, so
        reading and invalidating always use the same key. The Customers feature keeps its key factory, query options
        and fetch functions in its own <code>api.ts</code>.
      </p>
      <Compare
        beforeNote="Every component fetches and copies the answer into state. Three widgets mean three requests, and no shared cache."
        before={`function Widget() {
  const [data, setData] = useState<Summary>();
  useEffect(() => {
    let ignore = false;
    api.getSummary().then((d) => { if (!ignore) setData(d); });
    return () => { ignore = true; };
  }, []);
  return <p>{data?.customers ?? '...'}</p>;
}`}
        afterNote="One key, one cache entry. Widgets share one request, and the cache also gives loading, error and refetch."
        after={`function Widget() {
  const { data } = useQuery({
    queryKey: ['customers', 'summary'],
    queryFn: api.getSummary,
  });
  return <p>{data?.customers ?? '...'}</p>;
}`}
      />
      <CodeBlock
        title="Key idea: fresh data is served from cache; stale data is served, then refetched"
        code={`// staleTime: how long data counts as fresh (no refetch on mount)
// gcTime:    how long unused data stays in memory
// invalidateQueries({ queryKey: ['customers'] }) marks every key under that prefix stale`}
      />
      <p>
        <strong>PITFALL:</strong> copying query data into <code>useState</code> or a Redux slice creates two sources of
        truth. They drift apart. Read the data from the query, and derive anything else from it.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'state/server-vs-client-state',
  track: 'state',
  title: 'Server state vs client state',
  summary: 'Why server data belongs in a query cache, and where every other kind of state lives in Atlas.',
  sayIt: 'Server state is a cache of data we do not own, so we use a cache tool, not useState or a global store.',
  order: 10,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'apps/portal/src/app/query-client.ts', note: 'Default staleTime, retry rule and typed errors.' },
    { path: 'apps/portal/src/shared/api/query-keys.ts', note: 'Hierarchical key factory and the key convention.' },
    { path: 'docs/ARCHITECTURE.md', note: 'Section 6: the table of state homes.' },
    {
      path: 'apps/portal/src/features/customers/api.ts',
      note: 'The customerKeys factory and the query options for the list, the detail and the events.',
    },
  ],
  questions: [
    {
      q: 'What is the difference between server state and client state?',
      a: 'Server state is data owned by a server. We only keep a copy, so it can be stale, shared by many users, and changed by others. Client state is owned by the browser only, like an open dialog. Server state needs caching, refetching, retries and loading flags. Client state needs none of these, so useState or a small store is enough.',
      pocket: 'Server state is a cache of remote data; client state is owned by the UI.',
    },
    {
      q: 'Why not fetch in useEffect and keep the result in useState?',
      a: 'It works for one component, but every component repeats the code. Two components that need the same data send two requests. You must handle race conditions, loading and error flags, retries and cancel by hand. There is no shared cache, so going back to a page fetches again. A query library gives all of this from one key.',
      pocket: 'Hand-made fetching has no cache, no de-duplication and race bugs.',
    },
    {
      q: 'What do staleTime and gcTime mean in TanStack Query?',
      a: 'staleTime is how long data counts as fresh. While fresh, a new component that mounts uses the cache and sends no request. After that the data is stale, so it is shown first and refetched in the background. gcTime is how long unused data stays in memory before it is removed. They answer different questions: freshness and memory.',
      pocket: 'staleTime is freshness; gcTime is how long unused data stays in memory.',
    },
    {
      q: 'Where would you put a list of customers that the user filters?',
      a: 'The customers come from the server, so they live in TanStack Query. The filters go in the URL, so the page can be shared and the back button works. The query key includes the filters, so each filter set has its own cache entry. The count of "selected rows" is local client state. I derive anything else during render.',
      pocket: 'Data in Query, filters in the URL, selection in local state.',
    },
  ],
});

/**
 * WHAT   Lesson: the Repository pattern, as Atlas's per-feature `api.ts`.
 * WHY    Components that call `fetch` directly know too much: URLs, headers, parsing. A repository
 *        hides all of that behind a small interface, so the component only asks for data.
 * TOPIC  Repository pattern; interfaces; dependency inversion; async data access.
 * HOW    The demo defines `CustomerRepository` with two implementations: in memory, and a
 *        simulated "remote" one with a delay and a request log. A toggle swaps them. The search
 *        component only calls `repo.list(query)`, so it never knows which one it has.
 * TRADE-OFF  One more layer to write. In return, features are easy to test and a transport change
 *        touches one file.
 * SAY IT "The component asks for customers; the repository decides where they come from."
 * SEE    apps/portal/src/shared/api/http-client.ts, docs/FOUNDATION-GUIDE.md, learn/solid/dependency-inversion
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Input, Label } from '@atlas/ui';
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

interface Customer {
  readonly id: string;
  readonly name: string;
  readonly plan: 'Free' | 'Pro' | 'Team';
}

interface CustomerQuery {
  readonly search: string;
}

/** The only thing the component knows. No URL, no fetch, no timers. */
interface CustomerRepository {
  list(query: CustomerQuery): Promise<readonly Customer[]>;
}

// Made-up data. Nothing here is a real person.
const CUSTOMERS: readonly Customer[] = [
  { id: 'c1', name: 'Amira Hassan', plan: 'Pro' },
  { id: 'c2', name: 'Bruno Silva', plan: 'Free' },
  { id: 'c3', name: 'Chen Wei', plan: 'Team' },
  { id: 'c4', name: 'Dalia Nasser', plan: 'Pro' },
  { id: 'c5', name: 'Elena Petrova', plan: 'Free' },
  { id: 'c6', name: 'Farid Haddad', plan: 'Team' },
];

function filterCustomers(query: CustomerQuery): readonly Customer[] {
  const term = query.search.trim().toLowerCase();
  return CUSTOMERS.filter((c) => c.name.toLowerCase().includes(term));
}

/** Implementation 1: answers at once from an array. */
class InMemoryCustomerRepository implements CustomerRepository {
  list(query: CustomerQuery): Promise<readonly Customer[]> {
    return Promise.resolve(filterCustomers(query));
  }
}

/**
 * Implementation 2: pretends to be a server. SIMULATED: no network is used.
 * It waits 600 ms and writes a line to a request log, like a real HTTP client would.
 */
class SimulatedRemoteCustomerRepository implements CustomerRepository {
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(private readonly log: (line: string) => void) {}

  list(query: CustomerQuery): Promise<readonly Customer[]> {
    this.log(`GET /customers?search=${encodeURIComponent(query.search)}`);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        this.log('200 OK (simulated, 600 ms)');
        resolve(filterCustomers(query));
      }, 600);
      this.timers.add(timer);
    });
  }

  /** Clears waiting timers, so nothing runs after the demo is gone. */
  dispose(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }
}

type ViewState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'done'; readonly rows: readonly Customer[] };

/**
 * The consumer. It receives a repository and calls `list`. That is all it knows.
 * WHY a prop and not an import: this is how the feature stays unaware of the transport.
 */
function CustomerSearch({ repo, name }: { repo: CustomerRepository; name: string }) {
  const inputId = useId();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<ViewState>({ kind: 'idle' });
  // WHY a counter: if the user searches twice, only the newest answer may update the screen.
  const latest = useRef(0);

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const id = ++latest.current;
    setView({ kind: 'loading' });
    void repo.list({ search }).then((rows) => {
      if (id === latest.current) setView({ kind: 'done', rows });
    });
  };

  return (
    <div className="grid gap-2">
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <Label htmlFor={inputId}>Search customers ({name})</Label>
          <Input id={inputId} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Try: an" />
        </div>
        <Button type="submit" size="sm" loading={view.kind === 'loading'}>
          Search
        </Button>
      </form>
      <div aria-live="polite">
        {view.kind === 'idle' ? <p className="text-sm text-muted-foreground">Press Search.</p> : null}
        {view.kind === 'loading' ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
        {view.kind === 'done' ? (
          <ul aria-label="Customers" className="grid gap-1">
            {view.rows.length === 0 ? <li className="list-none text-sm text-muted-foreground">No matches.</li> : null}
            {view.rows.map((c) => (
              <li key={c.id} className="flex list-none items-center gap-2 rounded-md border bg-background p-2 text-sm">
                {c.name} <Badge tone="outline">{c.plan}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

type Mode = 'memory' | 'remote';

function Demo() {
  const [mode, setMode] = useState<Mode>('memory');
  const [requests, setRequests] = useState<readonly string[]>([]);
  // One instance of each, made once. The remote one writes into the request log.
  const [memoryRepo] = useState(() => new InMemoryCustomerRepository());
  const [remoteRepo] = useState(
    () => new SimulatedRemoteCustomerRepository((line) => setRequests((l) => [...l, line])),
  );

  useEffect(() => () => remoteRepo.dispose(), [remoteRepo]);

  const repo: CustomerRepository = mode === 'memory' ? memoryRepo : remoteRepo;

  return (
    <DemoFrame
      title="Swap the repository"
      instructions="Search with the in-memory repository, then switch to the simulated remote one. The component code is identical; only the repo changes."
    >
      <Toolbar label="Repository">
        <Button
          size="sm"
          variant={mode === 'memory' ? 'primary' : 'outline'}
          aria-pressed={mode === 'memory'}
          onClick={() => setMode('memory')}
        >
          In memory
        </Button>
        <Button
          size="sm"
          variant={mode === 'remote' ? 'primary' : 'outline'}
          aria-pressed={mode === 'remote'}
          onClick={() => setMode('remote')}
        >
          Simulated remote
        </Button>
        <Stat label="Requests logged" value={requests.length} />
      </Toolbar>

      {/* WHY key: a new repo starts a fresh search view, so old rows from the other source do not stay. */}
      <CustomerSearch key={mode} repo={repo} name={mode === 'memory' ? 'in memory' : 'simulated remote'} />

      <LogView label="Request log (remote only)" lines={requests} empty="The in-memory repository sends no requests." />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A <strong>repository</strong> is a small object that gives your app data, and hides where the data lives. The
        caller says <em>what</em> it wants ("list customers matching this query"). The repository knows <em>how</em>:
        which URL, which headers, how to parse and map errors.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          Each feature has an <code>api.ts</code> (customers, segments, pipelines and more). It holds query keys,
          TanStack Query <code>queryOptions</code> and write functions such as <code>patchCustomer</code>. Components
          never write a URL.
        </li>
        <li>
          The functions take the <code>HttpClient</code> interface from <code>shared/api</code> as a parameter. Each
          call passes a zod schema, so the repository returns <em>typed</em> data.
        </li>
        <li>
          Honest note: Atlas&apos;s <code>api.ts</code> is a module of plain functions, not a class behind a{' '}
          <code>CustomerRepository</code> interface like the demo. The swap point is the <code>HttpClient</code>. In
          tests the same functions talk to the in-browser mock back end through MSW, so component tests do not change.
        </li>
      </ul>
      <Compare
        beforeNote="The component knows the URL, the headers and the JSON shape. Changing the API means editing every screen."
        before={`function CustomerList() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    fetch('/api/customers?search=' + term, { headers: { Authorization: token } })
      .then((r) => r.json())
      .then(setRows); // any
  }, [term]);
}`}
        afterNote="The component asks one question. Transport, parsing and caching live in api.ts."
        after={`// features/customers/api.ts (simplified)
export function customerPageQuery(http: HttpClient, query: CustomerPageQuery) {
  return queryOptions({
    queryKey: customerKeys.paged(query),
    queryFn: ({ signal }) =>
      http.get('/customers', CustomerListPageSchema, { query: toQuery(query), signal }),
  });
}

// component
const http = useHttpClient();
const { data } = useQuery(customerPageQuery(http, query));`}
      />
      <CodeBlock
        title="The interface from the demo: the only thing the component sees"
        code={`interface CustomerRepository {
  list(query: CustomerQuery): Promise<readonly Customer[]>;
}`}
      />
      <p>
        <strong>Pitfall:</strong> do not leak the transport through the interface. If <code>list</code> returned a raw{' '}
        <code>Response</code>, every caller would again know about HTTP and the repository would hide nothing.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/repository',
  track: 'patterns',
  title: 'Repository pattern (api.ts per feature)',
  summary: 'Hide the transport behind a small interface so components ask for data and never know where it comes from.',
  sayIt: 'The component asks for customers; the repository decides where they come from.',
  order: 90,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'The HttpClient interface that every feature api.ts depends on.',
    },
    { path: 'docs/FOUNDATION-GUIDE.md', note: 'How the shared API layer and features fit together.' },
    {
      path: 'apps/portal/src/features/customers/api.ts',
      note: 'The customers repository: query keys, query options and write functions.',
    },
    { path: 'apps/portal/src/features/segments/api.ts', note: 'The same shape for segments.' },
  ],
  questions: [
    {
      q: 'What is the Repository pattern and why use it in a React app?',
      a: 'A repository is a small interface that gives the app data and hides the source. The component asks for what it needs and does not know about URLs, headers or parsing. This keeps components simple and makes the data layer easy to replace or fake in tests. In Atlas each feature has an api.ts that plays this role with TanStack Query.',
      pocket: 'An interface that hides where data comes from.',
    },
    {
      q: 'How is a repository different from just calling fetch in a hook?',
      a: 'A hook with fetch inside mixes two jobs: getting data and managing React state. A repository does only the first job and returns typed data. You can then reuse it in a query, a mutation or a test. If the API changes, you edit one file and not every hook.',
      pocket: 'It separates getting data from showing data.',
    },
    {
      q: 'How does a repository help with testing?',
      a: 'The component depends on an interface, so a test can pass an in-memory version. There is no network and no timing, so tests are fast and stable. I still keep tests that go through the real implementation, often with MSW, to check URLs and parsing. Atlas mostly does the second kind: the real api.ts functions run against a mock back end. This gives both speed and confidence.',
      pocket: 'Swap in a fake behind the same interface.',
    },
    {
      q: 'Is a repository the same as TanStack Query?',
      a: 'No. TanStack Query caches, refetches and tracks loading and error state. A repository only knows how to get and send data. In Atlas the two work together: api.ts builds the query options, and the repository functions are the queryFn. Each tool keeps its own job.',
      pocket: 'Repository fetches; Query caches and tracks status.',
    },
  ],
});

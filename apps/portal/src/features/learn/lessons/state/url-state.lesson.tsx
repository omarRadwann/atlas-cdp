/**
 * WHAT   Lesson: keeping shareable UI state (search, filters, page) in the URL.
 * WHY    A filtered list that lives only in `useState` cannot be shared, is lost on refresh, and
 *        the back button does nothing. The URL fixes all three.
 * TOPIC  URL state: `useSearchParams`, parsing untrusted input with zod, defaults, push vs replace.
 * HOW    The demo has a simulated address bar with its own back/forward history. The real router
 *        URL is never touched. The search text is parsed by a zod schema into typed filters, bad
 *        values fall back to defaults, and a list of invented customers is filtered from them.
 * TRADE-OFF  URL state is text, so every value must be parsed and validated. It is also visible
 *        to the user, so it must never hold secrets.
 * SAY IT "The URL is state the user can share: parse it with a schema, and treat bad values as defaults."
 * SEE    apps/portal/src/features/customers/hooks/useCustomerListState.ts, apps/portal/src/app/router.tsx,
 *        docs/ARCHITECTURE.md, learn/state/server-vs-client-state
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Input, Label, Select } from '@atlas/ui';
import { useState, type SubmitEvent } from 'react';
import { z } from 'zod';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Toolbar } from '../../components/index.ts';

const CITIES = ['all', 'Cairo', 'Alexandria', 'Giza'] as const;
type City = (typeof CITIES)[number];
const PAGE_SIZE = 4;

// WHY .catch: the URL is untrusted text. A bad value must not crash the page; it falls back.
const filtersSchema = z.object({
  q: z.string().trim().max(24).catch(''),
  city: z.enum(CITIES).catch('all'),
  page: z.coerce.number().int().min(1).catch(1),
});
type Filters = z.infer<typeof filtersSchema>;
const DEFAULTS: Filters = { q: '', city: 'all', page: 1 };

/** Parses a search string like "?q=ana&page=2" into typed filters. */
function parseFilters(search: string): Filters {
  const params = new URLSearchParams(search);
  return filtersSchema.parse(Object.fromEntries(params));
}

/** Writes filters back to a search string. Default values are left out to keep the URL short. */
function serializeFilters(filters: Filters): string {
  const params = new URLSearchParams();
  if (filters.q !== DEFAULTS.q) params.set('q', filters.q);
  if (filters.city !== DEFAULTS.city) params.set('city', filters.city);
  if (filters.page !== DEFAULTS.page) params.set('page', String(filters.page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

interface DemoCustomer {
  readonly name: string;
  readonly city: Exclude<City, 'all'>;
}
// Invented people. Not real data.
const CUSTOMERS: readonly DemoCustomer[] = [
  { name: 'Ana Prado', city: 'Cairo' },
  { name: 'Bram Okoye', city: 'Giza' },
  { name: 'Cleo Hartmann', city: 'Alexandria' },
  { name: 'Dev Marlow', city: 'Cairo' },
  { name: 'Elin Voss', city: 'Cairo' },
  { name: 'Farid Lindqvist', city: 'Giza' },
  { name: 'Gwen Adair', city: 'Alexandria' },
  { name: 'Hana Brightwell', city: 'Cairo' },
  { name: 'Ivo Sandoval', city: 'Giza' },
  { name: 'Jun Ashby', city: 'Alexandria' },
  { name: 'Kali Reyes', city: 'Cairo' },
  { name: 'Lars Fenwick', city: 'Giza' },
  { name: 'Mina Okafor', city: 'Alexandria' },
  { name: 'Nia Castellan', city: 'Cairo' },
  { name: 'Omar Whitlock', city: 'Giza' },
  { name: 'Pia Novak', city: 'Alexandria' },
];

/** Pure filter step. It is derived from the URL, never stored. */
function applyFilters(filters: Filters) {
  const needle = filters.q.toLowerCase();
  const matches = CUSTOMERS.filter(
    (c) => (filters.city === 'all' || c.city === filters.city) && c.name.toLowerCase().includes(needle),
  );
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  return { matches, pages, page, rows: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
}

interface History {
  readonly stack: readonly string[];
  readonly index: number;
}
const INITIAL: History = { stack: ['?city=Cairo&page=1'], index: 0 };

// Browser history in four pure functions. `push` drops the "forward" entries, as a browser does.
const push = (h: History, search: string): History =>
  search === h.stack[h.index] ? h : { stack: [...h.stack.slice(0, h.index + 1), search], index: h.index + 1 };
const replace = (h: History, search: string): History => ({
  stack: h.stack.map((s, i) => (i === h.index ? search : s)),
  index: h.index,
});
const back = (h: History): History => ({ ...h, index: Math.max(0, h.index - 1) });
const forward = (h: History): History => ({ ...h, index: Math.min(h.stack.length - 1, h.index + 1) });

function Demo() {
  const [history, setHistory] = useState<History>(INITIAL);
  // The text being typed in the address bar. `null` means "show the current URL".
  const [draft, setDraft] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  const search = history.stack[history.index] ?? '';
  const filters = parseFilters(search);
  const view = applyFilters(filters);
  const canBack = history.index > 0;
  const canForward = history.index < history.stack.length - 1;

  const go = (mode: 'push' | 'replace', next: Filters) => {
    const nextSearch = serializeFilters(next);
    setHistory((h) => (mode === 'push' ? push(h, nextSearch) : replace(h, nextSearch)));
    setNotes((n) => [...n, `${mode} ${nextSearch || '(empty)'}`].slice(-12));
    setDraft(null);
  };

  const submitAddress = (event: SubmitEvent) => {
    event.preventDefault();
    const typed = (draft ?? search).trim();
    setHistory((h) => push(h, typed));
    setNotes((n) => [...n, `push ${typed || '(empty)'} (typed by hand)`].slice(-12));
    setDraft(null);
  };

  return (
    <DemoFrame
      title="A simulated address bar"
      instructions="Type a bad value such as page=abc or city=Mars and press Go: it falls back to the default. Use the filters, then Back and Forward. The real browser URL is not changed."
    >
      <form className="flex flex-wrap items-end gap-2" onSubmit={submitAddress} aria-label="Simulated address bar">
        <div className="grid min-w-64 flex-1 gap-1">
          <Label htmlFor="url-address">Address (simulated): /customers + search</Label>
          <Input
            id="url-address"
            dir="ltr"
            className="font-mono"
            value={draft ?? search}
            onChange={(e) => setDraft(e.target.value)}
          />
        </div>
        <Button type="submit" size="sm">
          Go
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!canBack}
          onClick={() => {
            setHistory(back);
            setDraft(null);
          }}
        >
          Back
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!canForward}
          onClick={() => {
            setHistory(forward);
            setDraft(null);
          }}
        >
          Forward
        </Button>
      </form>

      <Toolbar label="Filters (they write to the URL)">
        <div className="grid gap-1">
          <Label htmlFor="url-q">Name contains</Label>
          {/* WHY replace: typing makes one history entry per key otherwise, and Back becomes useless. */}
          <Input
            id="url-q"
            value={filters.q}
            onChange={(e) => go('replace', { ...filters, q: e.target.value, page: 1 })}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="url-city">City</Label>
          <Select<City>
            id="url-city"
            aria-label="City"
            value={filters.city}
            options={CITIES.map((c) => ({ value: c, label: c === 'all' ? 'All cities' : c }))}
            onValueChange={(city) => go('push', { ...filters, city, page: 1 })}
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={view.page <= 1}
          onClick={() => go('push', { ...filters, page: view.page - 1 })}
        >
          Previous page
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={view.page >= view.pages}
          onClick={() => go('push', { ...filters, page: view.page + 1 })}
        >
          Next page
        </Button>
      </Toolbar>

      <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
        <Badge tone="outline">q = &quot;{filters.q}&quot;</Badge>
        <Badge tone="outline">city = {filters.city}</Badge>
        <Badge tone="outline">
          page = {view.page} of {view.pages}
        </Badge>
        <span className="text-muted-foreground">{view.matches.length} match(es)</span>
      </div>

      <ul className="grid gap-1" aria-label="Filtered customers (invented)">
        {view.rows.length === 0 ? <li className="text-sm text-muted-foreground">No customers match.</li> : null}
        {view.rows.map((c) => (
          <li
            key={c.name}
            className="flex items-center justify-between rounded-md border bg-background px-3 py-1 text-sm"
          >
            <span>{c.name}</span>
            <Badge tone="neutral">{c.city}</Badge>
          </li>
        ))}
      </ul>

      <div className="grid gap-3 md:grid-cols-2">
        <LogView
          label={`History stack (current is entry ${history.index + 1})`}
          lines={history.stack.map((s, i) => `${i === history.index ? '>' : ' '} /customers${s}`)}
        />
        <LogView label="What the code did" lines={notes} empty="Use a filter or the address bar." />
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>URL state</strong> means the filters, search text, page and selected item live in the address. Then a
        link opens the same view, a refresh keeps it, and the back button moves between views. In ARCHITECTURE.md
        section 6, search text, page, filters and selected node all live in search params.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          The Customers list reads its filters with <code>useSearchParams</code> from React Router in{' '}
          <code>useCustomerListState</code>. Each field is parsed on its own with a fallback, and any filter change
          resets the page to 1.
        </li>
        <li>The filters become part of the TanStack Query key, so each filter set has its own cache entry.</li>
        <li>
          Typing in a search box uses <strong>replace</strong> (no new history entry per key), and the Customers search
          also debounces the write. Paging uses <strong>push</strong>, so Back returns to the earlier view.
        </li>
      </ul>
      <CodeBlock
        title="Parse with a schema; bad values become defaults"
        code={`const schema = z.object({
  q: z.string().trim().max(24).catch(''),
  city: z.enum(['all', 'Cairo', 'Alexandria', 'Giza']).catch('all'),
  page: z.coerce.number().int().min(1).catch(1),
});
const filters = schema.parse(Object.fromEntries(searchParams));`}
      />
      <Compare
        beforeNote="Filters in useState. The link does not carry them, refresh loses them, and Back leaves the page."
        before={`const [city, setCity] = useState('all');
const [page, setPage] = useState(1);
// nothing in the URL`}
        afterNote="Filters in the URL. The same link gives the same view, and the browser keeps the history."
        after={`const [params, setParams] = useSearchParams();
const { city, page } = schema.parse(Object.fromEntries(params));
const setCity = (c: string) =>
  setParams({ city: c, page: '1' });   // push`}
      />
      <p>
        <strong>PITFALL:</strong> when a filter changes, reset <code>page</code> to 1; otherwise page 5 of a shorter
        list is empty. <strong>PITFALL:</strong> never put secrets or personal data in the URL: it ends up in history,
        logs and shared links.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'state/url-state',
  track: 'state',
  title: 'URL state',
  summary: 'Search, filters and page in the URL: shareable, survives refresh, works with Back. Parsed with zod.',
  sayIt: 'Shareable state belongs in the URL; I parse it with a schema and treat bad values as defaults.',
  order: 50,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'apps/portal/src/app/router.tsx', note: 'The real routes that the URL state belongs to.' },
    { path: 'docs/ARCHITECTURE.md', note: 'Section 6: URL state is the home of search, page and filters.' },
    {
      path: 'apps/portal/src/features/customers/hooks/useCustomerListState.ts',
      note: 'The hook that reads and writes the customer filters with useSearchParams.',
    },
    {
      path: 'apps/portal/src/features/customers/components/CustomerFilters.tsx',
      note: 'The search box: a debounced write to the URL with replace.',
    },
  ],
  questions: [
    {
      q: 'Why put filters in the URL and not in useState?',
      a: 'The URL makes the view shareable: a link opens the same list. It survives refresh and the back button works as users expect. It also makes the state visible, so it is easy to debug and to test. With useState all of this is lost. I keep in the URL anything the user may want to share or return to.',
      pocket: 'URL state is shareable, survives refresh and works with Back.',
    },
    {
      q: 'The URL is just text. How do you make it safe to use?',
      a: 'I parse it with a schema, such as zod, into typed values. Each field has a fallback with catch or default, so a bad value becomes the default instead of a crash. I also clamp values, for example a page past the last page. The rest of the code then works with typed filters, never with raw strings.',
      pocket: 'Parse with a schema and fall back to defaults.',
    },
    {
      q: 'When do you push a history entry and when do you replace it?',
      a: 'I push when the user makes a clear step, such as choosing a city or going to the next page. Back should return to the earlier view. I replace for fast changes like typing in a search box, because one entry per key press would fill the history. The question to ask is: would the user expect Back to undo this?',
      pocket: 'Push for steps the user expects Back to undo; replace for typing.',
    },
    {
      q: 'How do URL filters work with server state?',
      a: 'The filters are part of the query key, so each filter set is a separate cache entry. When the URL changes, the key changes and TanStack Query fetches or reads the cache. The URL is the source of truth for what the user wants; the query holds the data for it. I never copy the filters into another store.',
      pocket: 'URL holds the filters; they go into the query key.',
    },
  ],
});

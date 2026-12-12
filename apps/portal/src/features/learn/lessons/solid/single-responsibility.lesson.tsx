/**
 * WHAT   Lesson: the Single responsibility principle in React, shown as Atlas's
 *        route / container / view split.
 * WHY    "God components" that fetch, filter, format and draw are the most common React smell.
 *        Interviewers ask how you would split one.
 * TOPIC  SOLID: S (single responsibility); container and view components; custom hooks.
 * HOW    The demo lists change requests ("show cards instead of a table", "keep the search in
 *        the URL"...). For each one it shows which part must change: in the "before" design every
 *        request touches the one big component; in the "after" design each request touches one
 *        small part. The live preview is built from the small parts, and you can swap the view.
 * TRADE-OFF  More files and props to pass. For a tiny component, one file is fine.
 * SAY IT "A component should have one reason to change: the route reads the URL, the hook gets data, the view draws."
 * SEE    docs/ARCHITECTURE.md section 5, apps/portal/src/features/customers/routes/CustomerListRoute.tsx,
 *        learn/patterns/repository
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Input, Label, Select } from '@atlas/ui';
import { useId, useMemo, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { Compare, DemoFrame, Prose, RenderCounter, Stat } from '../../components/index.ts';

// ---------- The "after" design: one job per piece ----------

interface Person {
  readonly id: number;
  readonly name: string;
  readonly city: string;
  readonly tier: 'gold' | 'silver' | 'bronze';
}

// Invented data.
const PEOPLE: readonly Person[] = [
  { id: 1, name: 'Layla Haddad', city: 'Dubai', tier: 'gold' },
  { id: 2, name: 'Omar Nasser', city: 'Doha', tier: 'silver' },
  { id: 3, name: 'Sara Khalil', city: 'Dubai', tier: 'bronze' },
  { id: 4, name: 'Yousef Amin', city: 'Riyadh', tier: 'gold' },
  { id: 5, name: 'Mona Saleh', city: 'Muscat', tier: 'silver' },
];

/** Data job: pure filtering. Easy to unit test without React. */
function filterPeople(people: readonly Person[], search: string): Person[] {
  const q = search.trim().toLowerCase();
  return people.filter((p) => q === '' || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q));
}

/** Container job: get and shape data. In Atlas this would wrap `useQuery`. */
function usePeople(search: string): Person[] {
  return useMemo(() => filterPeople(PEOPLE, search), [search]);
}

/** View job: draw rows. Props in, nothing else. */
function PeopleTable({ people }: { people: readonly Person[] }) {
  return (
    <table className="w-full text-start text-sm">
      <thead>
        <tr className="text-muted-foreground">
          <th className="text-start font-medium">Name</th>
          <th className="text-start font-medium">City</th>
          <th className="text-start font-medium">Tier</th>
        </tr>
      </thead>
      <tbody>
        {people.map((p) => (
          <tr key={p.id} className="border-t">
            <td>{p.name}</td>
            <td>{p.city}</td>
            <td>{p.tier}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A second view job: same props, different drawing. Swapping it touches nothing else. */
function PeopleCards({ people }: { people: readonly Person[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {people.map((p) => (
        <li key={p.id} className="grid gap-1 rounded-md border bg-background p-2 text-sm">
          <strong>{p.name}</strong>
          <span className="text-muted-foreground">{p.city}</span>
          <Badge tone={p.tier === 'gold' ? 'warning' : 'neutral'}>{p.tier}</Badge>
        </li>
      ))}
    </ul>
  );
}

// ---------- The demo ----------

type Part = 'route' | 'container' | 'data' | 'view';
const PART_LABEL: Record<Part, string> = {
  route: 'Route (reads the URL)',
  container: 'Container hook (gets data)',
  data: 'Pure function (filters)',
  view: 'View (draws)',
};

const REQUESTS = [
  { id: 'cards', label: 'Show cards instead of a table', part: 'view' },
  { id: 'url', label: 'Keep the search text in the URL', part: 'route' },
  { id: 'cache', label: 'Read people from a cached query', part: 'container' },
  { id: 'city', label: 'Search by city as well as name', part: 'data' },
] as const satisfies readonly { id: string; label: string; part: Part }[];
type RequestId = (typeof REQUESTS)[number]['id'];

function Demo() {
  const searchId = useId();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [requestId, setRequestId] = useState<RequestId>('cards');
  const people = usePeople(search);
  const request = REQUESTS.find((r) => r.id === requestId) ?? REQUESTS[0];

  return (
    <DemoFrame
      title="One reason to change"
      instructions="Pick a change request and see what must be edited in each design. Then swap the view: the search and data code do not change."
    >
      <div className="grid gap-2 sm:max-w-md">
        <Label htmlFor={`${searchId}-req`}>Change request from the product team</Label>
        <Select<RequestId>
          id={`${searchId}-req`}
          value={requestId}
          onValueChange={setRequestId}
          options={REQUESTS.map((r) => ({ value: r.id, label: r.label }))}
        />
      </div>
      <div className="grid gap-3 md:grid-cols-2" aria-live="polite">
        <div className="grid content-start gap-2 rounded-md border p-3">
          <h4 className="text-sm font-semibold text-danger">Before: one big component</h4>
          <p className="text-sm">
            You edit <code>CustomerSearchPage.tsx</code> (fetch, filter, URL and drawing all live there). Every request
            lands in the same 300-line file, and every edit risks the other three jobs.
          </p>
          <Stat label="Parts touched" value="1 big file, all jobs" tone="bad" />
        </div>
        <div className="grid content-start gap-2 rounded-md border p-3">
          <h4 className="text-sm font-semibold text-success">After: one job per part</h4>
          <ul className="grid gap-1 text-sm">
            {(Object.keys(PART_LABEL) as Part[]).map((part) => (
              <li key={part} className="flex items-center gap-2">
                <Badge tone={part === request.part ? 'success' : 'outline'}>
                  {part === request.part ? 'edit' : 'untouched'}
                </Badge>
                {PART_LABEL[part]}
              </li>
            ))}
          </ul>
          <Stat label="Parts touched" value="1 small part" tone="good" />
        </div>
      </div>

      <div className="grid gap-2 rounded-md border bg-background p-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <Label htmlFor={searchId}>Search (container input)</Label>
            <Input id={searchId} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`${searchId}-view`}>View</Label>
            <Select<'table' | 'cards'>
              id={`${searchId}-view`}
              value={view}
              onValueChange={setView}
              options={[
                { value: 'table', label: 'Table view' },
                { value: 'cards', label: 'Card view' },
              ]}
            />
          </div>
          <RenderCounter label="Preview renders" />
        </div>
        {people.length === 0 ? (
          <p className="text-sm text-muted-foreground">No people match. Clear the search.</p>
        ) : view === 'table' ? (
          <PeopleTable people={people} />
        ) : (
          <PeopleCards people={people} />
        )}
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Single responsibility principle</strong> says a module should have <em>one reason to change</em>.
        &quot;Reason&quot; means one person or team asking for changes: design asks for a new look, product asks for a
        new filter, the back-end team changes the API. If one component serves all of them, their changes collide.
      </p>
      <h3>How Atlas splits a feature</h3>
      <ul>
        <li>
          <strong>Route component</strong>: reads URL params and composes the page.
        </li>
        <li>
          <strong>Container hooks</strong>: <code>useQuery</code> and store selectors; they get and shape data.
        </li>
        <li>
          <strong>View components</strong>: props in, events out. No fetching. Easy to put in Storybook.
        </li>
        <li>
          <strong>Pure functions</strong> in <code>packages/domain</code>: filtering, validation, graph rules. Unit
          tested without React.
        </li>
      </ul>
      <Compare
        beforeNote="One component fetches, filters, syncs the URL and draws. Four reasons to change."
        before={`function CustomerSearchPage() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    fetch('/api/customers?q=' + params.get('q'))
      .then((r) => r.json()).then(setRows);
  }, [params]);
  const visible = rows.filter(/* rules */);
  return <table>{/* 150 lines of markup */}</table>;
}`}
        afterNote="Each part has one job. A new look edits only the view; a new API edits only the hook."
        after={`// routes/CustomerListRoute.tsx (simplified): composes
function Component() {
  const [state, update] = useCustomerListState(); // URL state
  return (
    <>
      <CustomerFilters state={state} update={update} />
      <PagedCustomerList state={state} update={update} />
    </>
  );
}
// PagedCustomerList: useQuery(customerPageQuery(...))  (data)
// CustomerGrid: the table, its columns and selection   (view)
// parseCustomerListSearch(params): pure, unit tested`}
      />
      <p>
        Do not split for its own sake. A 40-line component with one job is already fine. Split when you see two reasons
        to change in one place, or when testing one job forces you to set up the others.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'solid/single-responsibility',
  track: 'solid',
  title: 'S: Single responsibility',
  summary: 'One reason to change per part: route, container hook, view and pure logic each do one job.',
  sayIt: 'A component should have one reason to change: the route reads the URL, the hook gets data, the view draws.',
  order: 10,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'docs/ARCHITECTURE.md', note: 'Section 5: the layers inside one feature.' },
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'Only talks to the network; components never call fetch.',
    },
    { path: 'packages/domain/src/graph/graph.ts', note: 'Pure graph logic with no React, tested on its own.' },
    {
      path: 'apps/portal/src/features/customers/routes/CustomerListRoute.tsx',
      note: 'The route composes the page from URL state; it fetches nothing.',
    },
    {
      path: 'apps/portal/src/features/customers/hooks/useCustomerListState.ts',
      note: 'URL state in one hook, with pure parse and serialize functions.',
    },
    {
      path: 'apps/portal/src/features/customers/components/CustomerGrid.tsx',
      note: 'The table view shared by both list modes.',
    },
    {
      path: 'apps/portal/src/features/customers/api.ts',
      note: 'Query keys and query options: the data job, out of the components.',
    },
  ],
  questions: [
    {
      q: 'What does the single responsibility principle mean in React?',
      a: 'It means a component or hook should have one reason to change. A reason is usually one source of change requests, like design, product rules or the API. In practice I split the route that reads the URL, the hook that gets data, and the view that draws. Pure rules go into plain functions. Each part can then change and be tested alone.',
      pocket: 'One reason to change: split URL, data, drawing and pure rules.',
    },
    {
      q: 'How do you split a large component that fetches, filters and renders?',
      a: 'First I move the fetching into a custom hook, ideally on top of TanStack Query. Then I move the filtering into a pure function that I can unit test. The component that is left only draws, so it takes props and raises events. Finally the route composes them and reads the URL. I do it step by step, with tests passing after each step.',
      pocket: 'Hook for data, pure function for rules, view for drawing, route to compose.',
    },
    {
      q: 'Can you split too much?',
      a: 'Yes. If every tiny piece is its own file, the reader jumps between ten files to follow one flow. Props get passed through many layers. I split when I see two different reasons to change in one place, or when a test of one job needs a lot of setup for another job. A small component with one clear job stays in one file.',
      pocket: 'Split on two reasons to change, not by line count.',
    },
  ],
});

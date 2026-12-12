/**
 * WHAT   Lesson: React Testing Library queries and their priority.
 * WHY    Choosing the wrong query makes tests brittle and hides accessibility bugs. Atlas tests
 *        find things the way a user (or a screen reader) does.
 * TOPIC  Testing Library: getBy / queryBy / findBy, role queries, the query priority list.
 * HOW    The demo renders a small sandbox form. The reader picks a query and its arguments.
 *        The demo then runs the REAL query from `@testing-library/dom` with `within(sandbox)`
 *        and shows the element it found, or the real error message.
 * TRADE-OFF  Role queries are slower than test ids and need correct markup. In return they
 *        fail when the markup is not accessible, which is a feature.
 * SAY IT "Query by role and name first: if the test cannot find it, a screen reader cannot either."
 * SEE    packages/ui/src/components/components.test.tsx, apps/portal/src/app/app.test.tsx, learn/testing/axe
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Button, Input, Label, Select } from '@atlas/ui';
import { within } from '@testing-library/dom';
import { useEffect, useRef, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Toolbar } from '../../components/index.ts';

type QueryKind = 'getByRole' | 'getByLabelText' | 'getByText' | 'getByTestId' | 'queryByText' | 'findByText';

const KIND_OPTIONS: readonly { value: QueryKind; label: string }[] = [
  { value: 'getByRole', label: 'getByRole (best)' },
  { value: 'getByLabelText', label: 'getByLabelText (forms)' },
  { value: 'getByText', label: 'getByText (non-interactive text)' },
  { value: 'getByTestId', label: 'getByTestId (last resort)' },
  { value: 'queryByText', label: 'queryByText (may be missing)' },
  { value: 'findByText', label: 'findByText (waits)' },
];

interface QuerySpec {
  readonly kind: QueryKind;
  /** Only used by getByRole. */
  readonly role: string;
  /** The accessible name (role), the label text, the text, or the test id. */
  readonly value: string;
}

type Outcome =
  | { readonly kind: 'found'; readonly summary: string }
  | { readonly kind: 'null' }
  | { readonly kind: 'error'; readonly message: string };

const MAX_MESSAGE = 700;

/** A short, readable description of an element: its tag and its attributes. */
function describeElement(element: HTMLElement): string {
  const attrs = Array.from(element.attributes)
    .map((a) => `${a.name}="${a.value}"`)
    .join(' ');
  const text = element.textContent.trim();
  return `<${element.tagName.toLowerCase()}${attrs ? ` ${attrs}` : ''}>${text}</${element.tagName.toLowerCase()}>`;
}

/**
 * Runs one real Testing Library query inside `root`.
 * WHY within(root): the queries are scoped to the sandbox, not to the whole lesson page.
 */
async function runQuery(root: HTMLElement, spec: QuerySpec): Promise<Outcome> {
  const scope = within(root);
  try {
    switch (spec.kind) {
      case 'getByRole':
        return {
          kind: 'found',
          summary: describeElement(scope.getByRole(spec.role, spec.value ? { name: spec.value } : undefined)),
        };
      case 'getByLabelText':
        return { kind: 'found', summary: describeElement(scope.getByLabelText(spec.value)) };
      case 'getByText':
        return { kind: 'found', summary: describeElement(scope.getByText(spec.value)) };
      case 'getByTestId':
        return { kind: 'found', summary: describeElement(scope.getByTestId(spec.value)) };
      case 'queryByText': {
        const element = scope.queryByText(spec.value);
        return element ? { kind: 'found', summary: describeElement(element) } : { kind: 'null' };
      }
      case 'findByText':
        // findBy waits (up to one second by default) and then rejects with the same error as getBy.
        return { kind: 'found', summary: describeElement(await scope.findByText(spec.value)) };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    // The real message includes a copy of the DOM; we cut it so it fits on screen.
    return {
      kind: 'error',
      message: message.length > MAX_MESSAGE ? `${message.slice(0, MAX_MESSAGE)}\n... (cut)` : message,
    };
  }
}

const PRESETS: readonly { label: string; spec: QuerySpec }[] = [
  { label: 'Button by role and name', spec: { kind: 'getByRole', role: 'button', value: 'Save changes' } },
  { label: 'Button by role, no name', spec: { kind: 'getByRole', role: 'button', value: '' } },
  { label: 'Input by label', spec: { kind: 'getByLabelText', role: 'button', value: 'Email address' } },
  { label: 'Missing text with getBy', spec: { kind: 'getByText', role: 'button', value: 'Saved' } },
  { label: 'Missing text with queryBy', spec: { kind: 'queryByText', role: 'button', value: 'Saved' } },
  { label: 'Wait for "Saved" with findBy', spec: { kind: 'findByText', role: 'button', value: 'Saved' } },
];

/** The form the queries run against. Click "Save changes" and a status appears after a short delay. */
function Sandbox() {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saving) return;
    // WHY a timer: this makes "Saved" appear later, so findBy has something to wait for.
    const timer = setTimeout(() => {
      setSaving(false);
      setSaved(true);
    }, 600);
    return () => {
      clearTimeout(timer);
    };
  }, [saving]);

  return (
    <form
      aria-label="Sandbox form"
      className="grid gap-2 rounded-md border border-dashed bg-background p-3"
      onSubmit={(e) => {
        e.preventDefault();
      }}
    >
      <h4 className="text-sm font-semibold">Profile</h4>
      <div className="grid gap-1">
        <Label htmlFor="rtl-sandbox-email">Email address</Label>
        <Input id="rtl-sandbox-email" type="email" placeholder="ana@example.com" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          type="button"
          data-testid="save-btn"
          onClick={() => {
            setSaved(false);
            setSaving(true);
          }}
        >
          Save changes
        </Button>
        <Button size="sm" type="button" variant="outline">
          Cancel
        </Button>
        {saving ? <span>Saving...</span> : null}
        {saved ? <span role="status">Saved</span> : null}
      </div>
    </form>
  );
}

function Demo() {
  const sandboxRef = useRef<HTMLDivElement>(null);
  const [spec, setSpec] = useState<QuerySpec>({ kind: 'getByRole', role: 'button', value: 'Save changes' });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [running, setRunning] = useState(false);

  const usesRole = spec.kind === 'getByRole';

  const run = async (next: QuerySpec) => {
    const root = sandboxRef.current;
    if (!root) return;
    setRunning(true);
    setOutcome(await runQuery(root, next));
    setRunning(false);
  };

  return (
    <DemoFrame
      title="Run a real Testing Library query"
      instructions="Pick a query and press Run. Try a preset, then change one word. Click Save changes in the sandbox, then run findByText for Saved."
    >
      <Toolbar label="Presets">
        {PRESETS.map((p) => (
          <Button
            key={p.label}
            size="sm"
            variant="outline"
            onClick={() => {
              setSpec(p.spec);
              void run(p.spec);
            }}
          >
            {p.label}
          </Button>
        ))}
      </Toolbar>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <div className="grid gap-1">
            <Label htmlFor="rtl-kind">Query</Label>
            <Select<QueryKind>
              id="rtl-kind"
              aria-label="Query"
              options={KIND_OPTIONS}
              value={spec.kind}
              onValueChange={(kind) => {
                setSpec((prev) => ({ ...prev, kind }));
              }}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="rtl-role">Role (getByRole only)</Label>
            <Input
              id="rtl-role"
              value={spec.role}
              disabled={!usesRole}
              onChange={(e) => {
                setSpec((prev) => ({ ...prev, role: e.target.value }));
              }}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="rtl-value">{usesRole ? 'Accessible name (optional)' : 'Text, label or test id'}</Label>
            <Input
              id="rtl-value"
              value={spec.value}
              onChange={(e) => {
                setSpec((prev) => ({ ...prev, value: e.target.value }));
              }}
            />
          </div>
          <CodeBlock
            title="The call the demo makes"
            code={
              usesRole
                ? `screen.getByRole('${spec.role}'${spec.value ? `, { name: '${spec.value}' }` : ''})`
                : `screen.${spec.kind}('${spec.value}')`
            }
          />
          <Button
            loading={running}
            onClick={() => {
              void run(spec);
            }}
          >
            Run query
          </Button>
        </div>

        <div className="grid content-start gap-2">
          <span className="text-xs font-medium text-muted-foreground">Sandbox (the queries search only here)</span>
          <div ref={sandboxRef}>
            <Sandbox />
          </div>
        </div>
      </div>

      <div className="grid gap-1" aria-live="polite">
        <span className="text-xs font-medium text-muted-foreground">Result</span>
        {outcome === null ? (
          <p className="rounded-md border bg-muted p-2 text-xs text-muted-foreground">Nothing run yet.</p>
        ) : outcome.kind === 'found' ? (
          <pre
            dir="ltr"
            className="overflow-x-auto rounded-md border bg-muted p-2 text-start font-mono text-xs text-success"
          >
            Found: {outcome.summary}
          </pre>
        ) : outcome.kind === 'null' ? (
          <p className="rounded-md border bg-muted p-2 text-xs">
            queryBy returned null: no element, and no error. Good for asserting something is absent.
          </p>
        ) : (
          <pre
            dir="ltr"
            className="overflow-x-auto whitespace-pre-wrap rounded-md border bg-muted p-2 text-start font-mono text-xs text-danger"
          >
            {outcome.message}
          </pre>
        )}
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        React Testing Library says:{' '}
        <em>the more your tests resemble the way your software is used, the more confidence they give</em>. A user does
        not look for a CSS class. They look for a button called "Save changes". So the queries find elements the way a
        user and a screen reader do.
      </p>
      <h3>Three families</h3>
      <ul>
        <li>
          <code>getBy...</code>: returns one element or <strong>throws</strong> (also when it finds more than one).
        </li>
        <li>
          <code>queryBy...</code>: returns the element or <code>null</code>. Use it to assert that something is
          <strong> not</strong> there.
        </li>
        <li>
          <code>findBy...</code>: returns a promise. It retries until the element appears or one second passes. Use it
          for things that show up later (after a fetch, a timer or an animation).
        </li>
      </ul>
      <h3>Query priority</h3>
      <ol>
        <li>
          <code>getByRole(role, {'{ name }'})</code>: works for almost everything. Best choice.
        </li>
        <li>
          <code>getByLabelText</code>: for form fields. It fails if the label is not connected to the input.
        </li>
        <li>
          <code>getByPlaceholderText</code>, <code>getByText</code>, <code>getByDisplayValue</code>.
        </li>
        <li>
          <code>getByAltText</code>, <code>getByTitle</code>.
        </li>
        <li>
          <code>getByTestId</code>: last resort. Users cannot see it, and it proves nothing about accessibility.
        </li>
      </ol>
      <h3>Why role queries also test accessibility</h3>
      <p>
        A role query uses the same accessibility tree as a screen reader. If a <code>div</code> with an{' '}
        <code>onClick</code> is used as a button, <code>getByRole('button')</code> will not find it. The test fails and
        points to the real bug. A test id would have passed.
      </p>
      <Compare
        beforeNote="Finds the element by an implementation detail. It still passes if the button is not a real button."
        before={`const save = container.querySelector('.btn-primary');
// or
screen.getByTestId('save-btn');`}
        afterNote="Finds it by role and name. It proves a real button exists with the name a user sees."
        after={`const save = screen.getByRole('button', { name: 'Save changes' });
await user.click(save);
expect(await screen.findByRole('status')).toHaveTextContent('Saved');`}
      />
      <p>
        Atlas follows this in <code>components.test.tsx</code> (UI package) and in <code>app.test.tsx</code> (the whole
        app). The demo above uses <code>within(element)</code> from <code>@testing-library/dom</code>; in tests{' '}
        <code>screen</code> is the same set of queries bound to <code>document.body</code>.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'testing/rtl-queries',
  track: 'testing',
  title: 'React Testing Library queries',
  summary: 'getBy, queryBy and findBy, the query priority list, and why role queries double as accessibility checks.',
  sayIt: 'Query by role and name first: if the test cannot find it, a screen reader cannot either.',
  order: 20,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/ui/src/components/components.test.tsx', note: 'Component tests that query by role and name.' },
    {
      path: 'apps/portal/src/app/app.test.tsx',
      note: 'Whole-app test: findBy for async content, role queries for navigation.',
    },
    {
      path: 'apps/portal/src/shared/test/render.tsx',
      note: 'renderWithProviders returns the user-event instance used with these queries.',
    },
  ],
  questions: [
    {
      q: 'What is the difference between getBy, queryBy and findBy?',
      a: 'getBy returns one element and throws if there are none or more than one. queryBy returns null when nothing matches, so I use it to assert that something is absent. findBy returns a promise and retries for a short time, so I use it for content that appears later. Each one also has an All version that returns an array.',
      pocket: 'getBy throws, queryBy returns null, findBy waits.',
    },
    {
      q: 'Which query should you prefer and why?',
      a: 'I prefer getByRole with a name. It uses the accessibility tree, so it finds elements the way a screen reader user does. If it fails, the markup is often not accessible, so the test finds a real bug. Next I use getByLabelText for form fields. getByTestId is the last resort because users cannot see test ids.',
      pocket: 'Role and name first; test id last.',
    },
    {
      q: 'How do you assert that something is NOT on the screen?',
      a: 'I use queryBy, because it returns null instead of throwing. Then I write expect(queryByText(...)).not.toBeInTheDocument(). For something that should disappear later, I use waitForElementToBeRemoved or waitFor. I never use getBy for this, because it throws before the assertion runs.',
      pocket: 'queryBy plus not.toBeInTheDocument.',
    },
    {
      q: 'Why does getByRole sometimes fail on an element that is on the screen?',
      a: 'The element may have a different role than you expect, for example a div with a click handler has no button role. It may also be hidden from the accessibility tree, or its accessible name may be different. The error message lists the roles and names it found, so I read that first. Then I fix the markup, not the test.',
      pocket: 'Wrong role, hidden element or wrong name. Read the error list.',
    },
  ],
});

/**
 * WHAT   Lesson: the testing pyramid, with Atlas's four levels (unit, component, integration, e2e).
 * WHY    "How do you decide what to test where?" is a very common senior interview question.
 *        Atlas has a clear rule for it (ARCHITECTURE.md section 12).
 * TOPIC  Testing strategy: the pyramid, cost versus confidence, one behaviour tested at the cheapest level.
 * HOW    The demo lists eight invented Atlas test scenarios. The reader picks a level for each one,
 *        gets feedback with a reason, and sees a pyramid that counts the choices live.
 * TRADE-OFF  A cheap test gives fast feedback but proves less wiring. An e2e test proves the wiring
 *        but is slow and can be flaky. We use all four, many at the bottom and few at the top.
 * SAY IT "Test each behaviour at the cheapest level that can still fail for the right reason."
 * SEE    vitest.config.ts, packages/domain/src/history/history.test.ts, apps/portal/e2e/smoke.spec.ts, learn/testing/rtl-queries
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button } from '@atlas/ui';
import { useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

type Level = 'unit' | 'component' | 'integration' | 'e2e';

interface LevelInfo {
  readonly id: Level;
  readonly label: string;
  readonly tool: string;
  readonly covers: string;
}

// Listed from the top of the pyramid (few, slow) to the bottom (many, fast).
const LEVELS: readonly LevelInfo[] = [
  { id: 'e2e', label: 'End-to-end', tool: 'Playwright', covers: 'A real browser and the production build.' },
  { id: 'integration', label: 'Integration', tool: 'RTL + MSW', covers: 'Real providers, store and mocked network.' },
  { id: 'component', label: 'Component', tool: 'RTL', covers: 'One component with plain props.' },
  { id: 'unit', label: 'Unit', tool: 'Vitest', covers: 'One pure function, no DOM.' },
];

interface Scenario {
  readonly id: string;
  readonly text: string;
  readonly answer: Level;
  readonly reason: string;
}

// All scenarios are invented for this lesson. The right level follows the table in ARCHITECTURE.md section 12.
const SCENARIOS: readonly Scenario[] = [
  {
    id: 's1',
    text: 'evaluateSegment returns the right customers for a nested OR group',
    answer: 'unit',
    reason:
      'It is a pure function in packages/domain. No DOM and no network are needed, so a unit test is fastest and clearest.',
  },
  {
    id: 's2',
    text: 'The consent toggle goes back to its old value when the server answers 500',
    answer: 'integration',
    reason:
      'This needs the real query client (optimistic update and rollback) and a mocked 500 from MSW. One component alone cannot show it.',
  },
  {
    id: 's3',
    text: 'The Button shows a spinner and is disabled while loading is true',
    answer: 'component',
    reason:
      'It depends only on props. Render the component, check the role and the disabled state. No providers are needed.',
  },
  {
    id: 's4',
    text: 'Build a pipeline on the canvas, save it, reload the page and see it again',
    answer: 'e2e',
    reason:
      'Saving and reloading crosses the service worker, storage and the real browser. Only a real browser proves the whole path.',
  },
  {
    id: 's5',
    text: 'Undo after three coalesced moves restores the first position',
    answer: 'unit',
    reason:
      'createHistory is pure TypeScript. A unit test can check this in a few lines, and see every edge case cheaply.',
  },
  {
    id: 's6',
    text: 'A dialog closes when the user presses Escape',
    answer: 'component',
    reason:
      'It is the behaviour of one component. RTL with user-event can press the key in jsdom without the whole app.',
  },
  {
    id: 's7',
    text: 'Sign in as a viewer and the Pipelines link is missing from the navigation',
    answer: 'integration',
    reason:
      'It needs the real session, router and role filter together, with the mock API. renderWithProviders does this in jsdom.',
  },
  {
    id: 's8',
    text: 'The service worker serves the mock API from the production build under /atlas-cdp/',
    answer: 'e2e',
    reason:
      'Service workers and the base path do not exist in jsdom. Only a browser that loads the built app can test them.',
  },
];

/** Counts how many choices fall on each level. Pure, so it is easy to test. */
function countByLevel(choices: Readonly<Record<string, Level | undefined>>): Record<Level, number> {
  const counts: Record<Level, number> = { unit: 0, component: 0, integration: 0, e2e: 0 };
  for (const level of Object.values(choices)) {
    if (level) counts[level] += 1;
  }
  return counts;
}

function Pyramid({ counts }: { counts: Record<Level, number> }) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return (
    <figure aria-label="Your pyramid" className="grid gap-1">
      <figcaption className="text-xs text-muted-foreground">Your pyramid (bar width follows your choices)</figcaption>
      <ul className="grid justify-items-center gap-1">
        {LEVELS.map((level) => {
          const n = counts[level.id];
          // WHY a minimum width: an empty level must still show its name.
          const width = total === 0 ? 30 : 30 + (70 * n) / total;
          return (
            <li
              key={level.id}
              className="flex items-center justify-between gap-2 rounded-md bg-primary-soft px-3 py-1 text-xs text-primary-soft-foreground"
              style={{ width: `${String(Math.round(width))}%` }}
            >
              <span>
                {level.label} <span className="text-muted-foreground">({level.tool})</span>
              </span>
              <Badge tone="primary">{n}</Badge>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

function Demo() {
  const [choices, setChoices] = useState<Readonly<Record<string, Level | undefined>>>({});

  const counts = countByLevel(choices);
  const answered = Object.keys(choices).length;
  const correct = SCENARIOS.filter((s) => choices[s.id] === s.answer).length;

  return (
    <DemoFrame
      title="Pick the right level"
      instructions="For each scenario, choose the cheapest level that can still catch the bug. You get a reason after each choice."
    >
      <Toolbar label="Score">
        <Stat label="Answered" value={`${String(answered)} / ${String(SCENARIOS.length)}`} />
        <Stat
          label="Matches Atlas"
          value={correct}
          {...(answered > 0 && correct === answered ? { tone: 'good' as const } : {})}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setChoices({});
          }}
        >
          Start again
        </Button>
      </Toolbar>

      <div className="grid gap-3">
        {SCENARIOS.map((scenario) => {
          const chosen = choices[scenario.id];
          const isRight = chosen === scenario.answer;
          const answerInfo = LEVELS.find((l) => l.id === scenario.answer);
          return (
            <fieldset key={scenario.id} className="grid gap-2 rounded-md border bg-background p-3">
              <legend className="px-1 text-sm font-medium">{scenario.text}</legend>
              <div className="flex flex-wrap gap-3">
                {LEVELS.map((level) => {
                  const inputId = `pyramid-${scenario.id}-${level.id}`;
                  return (
                    <label key={level.id} htmlFor={inputId} className="flex items-center gap-1 text-sm">
                      <input
                        type="radio"
                        id={inputId}
                        name={`pyramid-${scenario.id}`}
                        checked={chosen === level.id}
                        onChange={() => {
                          setChoices((prev) => ({ ...prev, [scenario.id]: level.id }));
                        }}
                      />
                      {level.label}
                    </label>
                  );
                })}
              </div>
              <p aria-live="polite" className="min-h-5 text-xs">
                {chosen === undefined ? (
                  <span className="text-muted-foreground">Choose a level.</span>
                ) : isRight ? (
                  <span className="text-success">Right. {scenario.reason}</span>
                ) : (
                  <span className="text-danger">
                    Atlas uses {answerInfo?.label ?? scenario.answer} here. {scenario.reason}
                  </span>
                )}
              </p>
            </fieldset>
          );
        })}
      </div>

      <Pyramid counts={counts} />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>testing pyramid</strong> is a rule for where to spend effort. Many fast, small tests sit at the
        bottom. Few slow, wide tests sit at the top. Each level costs more to write, to run and to debug, but it proves
        more of the real wiring.
      </p>
      <h3>The four Atlas levels</h3>
      <ul>
        <li>
          <strong>Unit (Vitest)</strong>: pure code in <code>packages/domain</code>, such as segment evaluation, cycle
          detection, history and batching. No DOM.
        </li>
        <li>
          <strong>Component (RTL)</strong>: one component with plain props, in <code>packages/ui</code>. jsdom is
          enough.
        </li>
        <li>
          <strong>Integration (RTL + MSW)</strong>: a feature flow with the real providers, store, router and a real
          query client. Only the network is mocked.
        </li>
        <li>
          <strong>End-to-end (Playwright)</strong>: a real browser on the production build. It is the only level that
          can test the service worker and the base path.
        </li>
      </ul>
      <p>
        The test config is shared. The root <code>vitest.config.ts</code> lists four <em>projects</em>, so one command
        runs every package, and each project has its own environment and setup file.
      </p>
      <CodeBlock
        title="vitest.config.ts (root)"
        code={`export default defineConfig({
  test: {
    projects: ['packages/domain', 'packages/mock-server', 'packages/ui', 'apps/portal'],
  },
});`}
      />
      <h3>How to choose</h3>
      <p>
        Ask: what is the cheapest test that would fail if this behaviour broke? If a pure function can fail alone, write
        a unit test. Do not test the same rule again at a higher level. A higher level should test the wiring, not
        repeat every edge case.
      </p>
      <Compare
        beforeNote="Every edge case of the rule goes through the browser. Slow, and one failure does not say which layer broke."
        before={`// e2e: 12 tests, one per operator and nesting
test('OR inside AND', async ({ page }) => {
  await page.goto('./segments');
  // click through the builder, wait for the table...
});`}
        afterNote="Edge cases live in a fast unit test. One e2e test proves the builder is wired to the engine."
        after={`// unit: every operator and nesting, no DOM
it('matches a nested OR group', () => {
  expect(evaluateSegment(rule, customer)).toBe(true);
});
// e2e: one test for the whole flow`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'testing/pyramid',
  track: 'testing',
  title: 'The testing pyramid',
  summary:
    'Unit, component, integration and end-to-end tests: what each level proves, what it costs, and how to choose.',
  sayIt: 'Test each behaviour at the cheapest level that can still fail for the right reason.',
  order: 10,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'vitest.config.ts', note: 'One root config with four projects (domain, mock-server, ui, portal).' },
    { path: 'packages/domain/src/history/history.test.ts', note: 'A unit test of pure code: no DOM, no network.' },
    {
      path: 'apps/portal/src/shared/test/render.tsx',
      note: 'renderWithProviders: the integration level (real providers, mocked network).',
    },
    { path: 'apps/portal/e2e/smoke.spec.ts', note: 'The end-to-end level: real browser, production build.' },
    {
      path: 'apps/portal/e2e/pipelines.spec.ts',
      note: 'Scenario s4 for real: build a pipeline, save, reload and see it again.',
    },
    { path: 'docs/ARCHITECTURE.md', note: 'Section 12: the pyramid table for Atlas.' },
  ],
  questions: [
    {
      q: 'What is the testing pyramid and why is it a pyramid?',
      a: 'It is a guide for how many tests to write at each level. Unit tests are fast and cheap, so we write many. End-to-end tests are slow and can be flaky, so we write few. The shape shows that most confidence should come from the cheap tests at the base, with a thin top that proves the whole system works together.',
      pocket: 'Many fast unit tests, fewer integration tests, very few e2e tests.',
    },
    {
      q: 'How do you decide whether a test should be a unit, component, integration or e2e test?',
      a: 'I ask what the cheapest test is that would fail if the behaviour broke. A pure function gets a unit test. A component that depends only on props gets a component test. A flow that needs the store, router and network gets an integration test with MSW. Only things that need a real browser, such as a service worker, get an e2e test.',
      pocket: 'The cheapest level that can still fail for the right reason.',
    },
    {
      q: 'Why not write only end-to-end tests, since they test the real thing?',
      a: 'They are slow, so feedback comes late. They are harder to debug, because a failure can come from any layer. They can also be flaky because of timing and the network. A suite of only e2e tests becomes expensive and people stop trusting it. I keep a few for the critical user paths and cover the details below.',
      pocket: 'Real but slow and flaky; keep e2e for the critical paths.',
    },
    {
      q: 'What is the difference between a component test and an integration test in Atlas?',
      a: 'A component test renders one component with props and checks what the user sees. An integration test renders the real tree with providers, a real query client and the mock API. The integration test finds wiring bugs that isolated tests miss. Both use React Testing Library and run in jsdom, so the difference is how much of the real app is included.',
      pocket: 'Component: one piece with props. Integration: real wiring, fake network only.',
    },
  ],
});

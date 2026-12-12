/**
 * WHAT   Lesson: automated accessibility checks with axe-core.
 * WHY    Missing labels and alt text are easy to add and hard to notice. axe finds many of them
 *        automatically, in unit tests and in the browser.
 * TOPIC  Accessibility testing: axe-core rules, impact levels, what automation cannot catch.
 * HOW    The demo renders a small sandbox. Checkboxes add a bug (input without label, image
 *        without alt, icon button without a name, low-contrast text). "Run axe" calls the REAL
 *        `axe.run(element, options)` on the sandbox and lists the violations.
 * TRADE-OFF  axe catches only part of the possible problems (the checks that a machine can decide).
 *        Keyboard use, focus order and meaning still need a human and a real screen reader.
 * SAY IT "axe catches the cheap accessibility bugs early; people still test keyboard and meaning."
 * SEE    packages/ui/src/test/axe.ts, apps/portal/e2e/smoke.spec.ts, learn/testing/rtl-queries
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Checkbox, Label } from '@atlas/ui';
import { useRef, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

type BugKey = 'noLabel' | 'noAlt' | 'noName' | 'lowContrast';
type Bugs = Readonly<Record<BugKey, boolean>>;

const BUGS: readonly { key: BugKey; label: string; rule: string }[] = [
  { key: 'noLabel', label: 'Input without a label', rule: 'label' },
  { key: 'noAlt', label: 'Image without alt text', rule: 'image-alt' },
  { key: 'noName', label: 'Icon button without a name', rule: 'button-name' },
  { key: 'lowContrast', label: 'Low-contrast text', rule: 'color-contrast' },
];

// A 1x1 transparent image, so no network request is made.
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

interface Violation {
  readonly id: string;
  readonly impact: string;
  readonly help: string;
  readonly count: number;
  readonly firstHtml: string;
}

interface RunResult {
  readonly bugs: Bugs;
  readonly violations: readonly Violation[];
  readonly passes: number;
  readonly incomplete: number;
  readonly contrastSkipped: boolean;
}

/**
 * The sandbox. It is a fragment (not a full page), so each bug is switched on by a prop.
 * WHY plain elements for the bugs: the point is to show what a missing label or alt looks like.
 */
function Sandbox({ bugs }: { bugs: Bugs }) {
  return (
    <section aria-label="Sandbox" className="grid gap-2 rounded-md border border-dashed bg-white p-3 text-black">
      <h4 className="text-sm font-semibold">Contact card</h4>
      {bugs.noLabel ? (
        <input type="text" className="rounded border px-2 py-1 text-sm" />
      ) : (
        <>
          <label htmlFor="axe-name" className="text-sm">
            Your name
          </label>
          <input id="axe-name" type="text" className="rounded border px-2 py-1 text-sm" />
        </>
      )}
      {bugs.noAlt ? (
        // eslint-disable-next-line jsx-a11y-x/alt-text -- the missing alt is the bug this demo shows on purpose.
        <img src={PIXEL} width={24} height={24} />
      ) : (
        <img src={PIXEL} width={24} height={24} alt="Company logo" />
      )}
      <div>
        {bugs.noName ? (
          <button type="button" className="rounded border px-2 py-1 text-sm">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        ) : (
          <button type="button" className="rounded border px-2 py-1 text-sm" aria-label="Close card">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        )}
      </div>
      <p
        className="text-sm"
        style={
          bugs.lowContrast
            ? { color: '#bdbdbd', backgroundColor: '#ffffff' }
            : { color: '#1a1a1a', backgroundColor: '#ffffff' }
        }
      >
        We reply within one working day.
      </p>
    </section>
  );
}

/** jsdom has no layout or painting, so axe cannot compute colours there. */
function isJsdom(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

/**
 * Runs axe on one element and turns the result into plain data.
 * WHY disable `region`: that rule wants every part of a PAGE inside a landmark. axe already skips
 *     it when the context is one element (as here), so turning it off only makes that explicit.
 * PITFALL: axe.run must not run twice at the same time; the button is disabled while it runs.
 */
async function runAxe(root: Element, bugs: Bugs): Promise<RunResult> {
  const contrastSkipped = isJsdom();
  // WHY a dynamic import: axe-core is about 550 kB. Loading it on the first "Run axe" click keeps
  // it out of this lesson's chunk, so opening the lesson stays fast.
  const { default: axe } = await import('axe-core');
  const results = await axe.run(root, {
    rules: {
      region: { enabled: false },
      ...(contrastSkipped ? { 'color-contrast': { enabled: false } } : {}),
    },
  });
  return {
    bugs,
    violations: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact ?? 'unknown',
      help: v.help,
      count: v.nodes.length,
      firstHtml: v.nodes[0]?.html ?? '',
    })),
    passes: results.passes.length,
    incomplete: results.incomplete.length,
    contrastSkipped,
  };
}

function Demo() {
  const sandboxRef = useRef<HTMLDivElement>(null);
  const [bugs, setBugs] = useState<Bugs>({ noLabel: false, noAlt: false, noName: false, lowContrast: false });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    const root = sandboxRef.current;
    if (!root) return;
    setRunning(true);
    setError(null);
    try {
      setResult(await runAxe(root, bugs));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'axe failed for an unknown reason');
    } finally {
      setRunning(false);
    }
  };

  const stale = result !== null && BUGS.some((b) => result.bugs[b.key] !== bugs[b.key]);

  return (
    <DemoFrame
      title="Break it, then run axe"
      instructions="Run axe on the clean sandbox first (no violations). Then tick a bug and run again. Each bug maps to one axe rule."
    >
      <fieldset className="grid gap-2">
        <legend className="text-xs font-medium text-muted-foreground">Introduce bugs</legend>
        {BUGS.map((bug) => {
          const id = `axe-bug-${bug.key}`;
          return (
            <div key={bug.key} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={bugs[bug.key]}
                onCheckedChange={(checked) => {
                  setBugs((prev) => ({ ...prev, [bug.key]: checked === true }));
                }}
              />
              <Label htmlFor={id}>
                {bug.label} <span className="text-xs text-muted-foreground">(rule: {bug.rule})</span>
              </Label>
            </div>
          );
        })}
      </fieldset>

      <div ref={sandboxRef}>
        <Sandbox bugs={bugs} />
      </div>

      <Toolbar label="Run">
        <Button
          loading={running}
          onClick={() => {
            void run();
          }}
        >
          Run axe
        </Button>
        {stale ? <Badge tone="warning">Bugs changed since the last run. Run again.</Badge> : null}
      </Toolbar>

      <div className="grid gap-2" aria-live="polite">
        {error ? <p className="rounded-md border bg-muted p-2 text-sm text-danger">axe error: {error}</p> : null}
        {result === null ? (
          <p className="text-sm text-muted-foreground">No run yet.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Stat
                label="Violations"
                value={result.violations.length}
                tone={result.violations.length === 0 ? 'good' : 'bad'}
              />
              <Stat label="Rules passed" value={result.passes} />
              <Stat label="Needs review" value={result.incomplete} />
            </div>
            {result.contrastSkipped ? (
              <p className="text-xs text-muted-foreground">
                This environment (jsdom) cannot compute colours, so the color-contrast rule was skipped. In a real
                browser it runs.
              </p>
            ) : null}
            {result.violations.length === 0 ? (
              <p className="text-sm text-success">No violations found in the sandbox.</p>
            ) : (
              <ul className="grid gap-2" aria-label="Violations">
                {result.violations.map((v) => (
                  <li key={v.id} className="grid gap-1 rounded-md border bg-background p-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <code>{v.id}</code>
                      <Badge tone={v.impact === 'critical' || v.impact === 'serious' ? 'danger' : 'warning'}>
                        {v.impact}
                      </Badge>
                      <span>{v.help}</span>
                      <span className="text-xs text-muted-foreground">
                        ({v.count} element{v.count === 1 ? '' : 's'})
                      </span>
                    </div>
                    <pre dir="ltr" className="overflow-x-auto text-start font-mono text-xs text-muted-foreground">
                      {v.firstHtml}
                    </pre>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>axe-core</strong> is an engine that checks the DOM against accessibility rules (based on WCAG). Each
        rule has an <code>id</code> (like <code>image-alt</code>), an <code>impact</code> (minor, moderate, serious,
        critical) and a short <code>help</code> text. It returns four lists: <code>violations</code>,{' '}
        <code>passes</code>, <code>incomplete</code> (a human must decide) and <code>inapplicable</code>.
      </p>
      <h3>Where Atlas runs axe</h3>
      <ul>
        <li>
          <strong>Component tests.</strong> <code>expectNoAxeViolations(container)</code> in{' '}
          <code>packages/ui/src/test/axe.ts</code> calls <code>axe.run</code> and fails with a list of rule ids.{' '}
          <code>color-contrast</code> is off there, because jsdom has no layout.
        </li>
        <li>
          <strong>End-to-end.</strong> Every Playwright spec in <code>apps/portal/e2e/</code> runs{' '}
          <code>new AxeBuilder({'{ page }'}).include(&apos;main&apos;).analyze()</code> from{' '}
          <code>@axe-core/playwright</code> on its pages, in a real browser where colour contrast works. Some specs scan
          again after a change, for example after switching to Arabic.
        </li>
      </ul>
      <CodeBlock
        title="packages/ui/src/test/axe.ts (shortened)"
        code={`const results = await axe.run(container, {
  rules: { 'color-contrast': { enabled: false } },
});
expect(results.violations.map((v) => v.id)).toEqual([]);`}
      />
      <h3>What axe cannot do</h3>
      <p>
        Automatic tools find only the problems a machine can decide. They cannot tell if alt text is a good description,
        if the focus order makes sense, or if a screen reader announces things clearly. Treat axe as the first filter,
        and still test with the keyboard and a screen reader.
      </p>
      <Compare
        beforeNote="An icon button with no accessible name. A screen reader says only 'button'."
        before={`<button onClick={close}>
  <XIcon />
</button>`}
        afterNote="The name comes from aria-label. axe passes, and getByRole('button', { name: 'Close card' }) works too."
        after={`<button onClick={close} aria-label="Close card">
  <XIcon aria-hidden="true" />
</button>`}
      />
      <p>
        Note on the <code>region</code> rule: it expects all page content to sit in landmarks. axe reports it only when
        it scans the whole document. A scan of one element (a test container, this sandbox, or{' '}
        <code>include(&apos;main&apos;)</code> in the e2e specs) does not report it, so Atlas leaves the rule on. This
        demo turns it off only to be explicit that it scans a fragment.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'testing/axe',
  track: 'testing',
  title: 'Accessibility checks with axe',
  summary:
    'Run axe-core on rendered DOM in unit tests and in the browser, read violations, and know what it cannot catch.',
  sayIt: 'axe catches the cheap accessibility bugs early; people still test keyboard use and meaning.',
  order: 60,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/ui/src/test/axe.ts',
      note: 'expectNoAxeViolations: axe.run on a container, color-contrast off in jsdom.',
    },
    {
      path: 'apps/portal/e2e/smoke.spec.ts',
      note: 'AxeBuilder scans the main region in a real browser, where contrast is checked.',
    },
    {
      path: 'apps/portal/e2e/segments.spec.ts',
      note: 'Two axe scans: the builder in English, then again in Arabic (right-to-left).',
    },
  ],
  questions: [
    {
      q: 'How do you test accessibility automatically?',
      a: 'I run axe-core. In component tests I call axe.run on the rendered container and fail if there are violations. In Playwright I use @axe-core/playwright in a real browser, which can also check colour contrast. This catches missing labels, missing alt text, bad ARIA and similar problems early. It is only the first filter, so I also test with the keyboard.',
      pocket: 'axe.run in component tests and AxeBuilder in e2e; then manual checks.',
    },
    {
      q: 'Why is color-contrast turned off in the unit tests?',
      a: 'jsdom does not do layout or painting, so it cannot work out the real colours of text and its background. The rule would give wrong or incomplete results. We turn it off in jsdom and check contrast in the Playwright test, where a real browser runs. The rest of the rules work well in jsdom.',
      pocket: 'jsdom has no real styles; contrast is checked in the browser.',
    },
    {
      q: 'What kinds of accessibility problems can axe not find?',
      a: 'It cannot judge quality or meaning. It cannot tell if alt text describes the image well, if the focus order is logical, or if the keyboard can reach and use every control. It cannot hear what a screen reader says. Automatic tools find only part of the issues, so manual checks are still needed.',
      pocket: 'Quality, meaning, focus order and real screen reader behaviour.',
    },
    {
      q: 'A full-page axe scan reports a region violation. What does it mean, and what do you do?',
      a: 'The region rule checks that all page content is inside landmarks such as header, nav, main or footer. Screen reader users jump between landmarks, so content outside them is easy to miss. axe reports this rule only when it scans the whole document, not when it scans one element. I fix it in the page layout by moving the content into a landmark. I do not turn the rule off, because on a full page it is a real signal.',
      pocket: 'Content sits outside every landmark; fix the layout, do not silence the rule.',
    },
  ],
});

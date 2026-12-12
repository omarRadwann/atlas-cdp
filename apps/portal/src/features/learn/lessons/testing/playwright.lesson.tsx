/**
 * WHAT   Lesson: end-to-end tests with Playwright: locators, auto-waiting and web-first assertions.
 * WHY    Real browsers are asynchronous. A test that checks "once, now" fails when the page is a
 *        little slow. Playwright's assertions retry, so the test waits only as long as needed.
 * TOPIC  Playwright: locators, auto-waiting, web-first assertions, traces, flaky tests.
 * HOW    The demo simulates a page where "Saved" appears after a random delay (chosen when you
 *        click). Two simulated checkers run: "check once now" and an "auto-waiting expect" that
 *        polls every 100 ms up to a timeout. A log shows every attempt.
 * TRADE-OFF  Auto-waiting makes tests stable, but a very long timeout can hide a slow page.
 *        We keep the default timeouts and fix slowness in the app instead.
 * SAY IT "Use locators and web-first assertions: they retry until the page is ready, so no sleeps."
 * SEE    apps/portal/e2e/smoke.spec.ts, apps/portal/playwright.config.ts, learn/testing/async-and-sockets
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Select } from '@atlas/ui';
import { useEffect, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

const POLL_MS = 100;

/**
 * A tiny simulated page and test runner. It owns every timer, so the component can clean up
 * with one call. It is plain code, not React, so the timers are easy to follow.
 * WHY a class: timers are mutable handles; one object keeps them together and disposable.
 */
class SimPage {
  private appearAt: number | null = null;
  private clickedAt = 0;
  private appearTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  /** The user clicks Save: "Saved" will show after `delayMs`. */
  click(delayMs: number, onAppear: () => void): void {
    this.dispose();
    this.clickedAt = performance.now();
    this.appearAt = this.clickedAt + delayMs;
    this.appearTimer = setTimeout(onAppear, delayMs);
  }

  /** Milliseconds since the click. */
  elapsed(): number {
    return Math.round(performance.now() - this.clickedAt);
  }

  /** Is the "Saved" message visible right now? */
  isVisible(): boolean {
    return this.appearAt !== null && performance.now() >= this.appearAt;
  }

  /** Auto-waiting check: look every POLL_MS until it is visible or the timeout is over. */
  expectVisible(
    timeoutMs: number,
    onAttempt: (n: number, at: number, ok: boolean) => void,
    onDone: (ok: boolean) => void,
  ): void {
    this.stopPolling();
    const startedAt = performance.now();
    let attempt = 0;
    const state = { finished: false }; // an object, because TypeScript cannot see closure writes to a let
    const check = () => {
      attempt += 1;
      const ok = this.isVisible();
      onAttempt(attempt, this.elapsed(), ok);
      if (ok || performance.now() - startedAt >= timeoutMs) {
        state.finished = true;
        this.stopPolling();
        onDone(ok);
      }
    };
    check(); // The first look is immediate, like Playwright.
    if (!state.finished) this.pollTimer = setInterval(check, POLL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  dispose(): void {
    if (this.appearTimer !== null) clearTimeout(this.appearTimer);
    this.appearTimer = null;
    this.stopPolling();
  }
}

type Timeout = '500' | '1000' | '2000';
const TIMEOUT_OPTIONS = [
  { value: '500', label: 'timeout 500 ms' },
  { value: '1000', label: 'timeout 1000 ms' },
  { value: '2000', label: 'timeout 2000 ms' },
] as const;

function Demo() {
  const [page] = useState(() => new SimPage());
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [chosenDelay, setChosenDelay] = useState<number | null>(null);
  const [timeout, setTimeoutChoice] = useState<Timeout>('1000');
  const [log, setLog] = useState<readonly string[]>([]);
  const [results, setResults] = useState({ oncePass: 0, onceFail: 0, waitPass: 0, waitFail: 0 });

  useEffect(
    () => () => {
      page.dispose();
    },
    [page],
  );

  const add = (line: string) => {
    setLog((prev) => [...prev, line]);
  };

  const click = () => {
    // The random delay is chosen here, in the click handler, never during render.
    const delayMs = 150 + Math.round(Math.random() * 1350);
    setChosenDelay(delayMs);
    setPhase('saving');
    add('--- click "Save" (the page will show "Saved" after a hidden random delay)');
    page.click(delayMs, () => {
      setPhase('saved');
      add(`t=${String(page.elapsed())} ms  page: "Saved" is now visible`);
    });
  };

  const checkOnce = () => {
    const ok = page.isVisible();
    add(`t=${String(page.elapsed())} ms  CHECK ONCE: ${ok ? 'pass' : 'FAIL, not there yet'}`);
    setResults((r) => (ok ? { ...r, oncePass: r.oncePass + 1 } : { ...r, onceFail: r.onceFail + 1 }));
  };

  const autoWait = () => {
    const limit = Number(timeout);
    add(`--- expect(locator).toBeVisible({ timeout: ${String(limit)} }) starts`);
    page.expectVisible(
      limit,
      (n, at, ok) => {
        add(`t=${String(at)} ms  attempt ${String(n)}: ${ok ? 'visible' : 'not visible yet'}`);
      },
      (ok) => {
        add(ok ? 'AUTO-WAIT: pass' : `AUTO-WAIT: FAIL, timeout after ${String(limit)} ms`);
        setResults((r) => (ok ? { ...r, waitPass: r.waitPass + 1 } : { ...r, waitFail: r.waitFail + 1 }));
      },
    );
  };

  return (
    <DemoFrame
      title="Check once, or wait"
      instructions='Press "Save", then at once press "Check once now". Press Save again and use "Auto-waiting expect". Try a short timeout to see a real failure.'
    >
      <div className="grid gap-2 rounded-md border border-dashed bg-background p-3">
        <span className="text-xs font-medium text-muted-foreground">Simulated page</span>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={click}>
            Save
          </Button>
          <span aria-live="polite" className="text-sm">
            {phase === 'idle' ? 'Waiting for a click.' : null}
            {phase === 'saving' ? 'Saving...' : null}
            {phase === 'saved' ? <strong className="text-success">Saved</strong> : null}
          </span>
          {phase === 'saved' && chosenDelay !== null ? (
            <Badge tone="outline">the random delay was {chosenDelay} ms</Badge>
          ) : null}
        </div>
      </div>

      <Toolbar label="Checkers">
        <Button size="sm" variant="secondary" disabled={phase === 'idle'} onClick={checkOnce}>
          Check once now
        </Button>
        <Button size="sm" variant="secondary" disabled={phase === 'idle'} onClick={autoWait}>
          Auto-waiting expect
        </Button>
        <div className="grid gap-1">
          <Label htmlFor="pw-timeout" className="sr-only">
            Auto-wait timeout
          </Label>
          <Select<Timeout>
            id="pw-timeout"
            aria-label="Auto-wait timeout"
            options={TIMEOUT_OPTIONS}
            value={timeout}
            onValueChange={setTimeoutChoice}
          />
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setLog([]);
            setResults({ oncePass: 0, onceFail: 0, waitPass: 0, waitFail: 0 });
          }}
        >
          Clear log
        </Button>
      </Toolbar>

      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Check once: pass" value={results.oncePass} />
        <Stat
          label="Check once: fail"
          value={results.onceFail}
          {...(results.onceFail > 0 ? { tone: 'bad' as const } : {})}
        />
        <Stat label="Auto-wait: pass" value={results.waitPass} />
        <Stat
          label="Auto-wait: fail"
          value={results.waitFail}
          {...(results.waitFail > 0 ? { tone: 'bad' as const } : {})}
        />
      </div>

      <LogView
        label="Attempts (simulated browser test; times are measured live)"
        lines={log}
        empty="Press Save, then a checker."
      />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Playwright</strong> drives a real browser. Atlas has one end-to-end spec per main flow in{' '}
        <code>apps/portal/e2e/</code> (customers, segments, pipelines, identity graph, live dashboard, Learn, co-pilot
        and a smoke test). They run against the <strong>production build</strong> served by <code>vite preview</code>{' '}
        under <code>/atlas-cdp/</code>, and each one also runs an axe scan on its pages. This is the only level that can
        test the service worker, lazy chunks, the base path and RTL together.
      </p>
      <h3>Three ideas to explain</h3>
      <ul>
        <li>
          <strong>Locators.</strong> <code>page.getByRole('button', {'{ name: "Sign in" }'})</code> describes how to
          find an element. It does not find it yet. It looks again every time you use it, so it never goes stale. The
          queries match React Testing Library: role, label, text.
        </li>
        <li>
          <strong>Auto-waiting.</strong> Before <code>click()</code>, Playwright waits until the element is visible,
          stable, enabled and not covered. You write no sleeps.
        </li>
        <li>
          <strong>Web-first assertions.</strong> <code>await expect(locator).toBeVisible()</code> retries until it
          passes or the timeout ends. Compare this with <code>expect(await locator.isVisible())</code>, which checks
          once and is flaky.
        </li>
      </ul>
      <Compare
        beforeNote="Reads the state once. If the message is a few milliseconds late, the test fails on some runs and not on others."
        before={`await page.getByRole('button', { name: 'Save' }).click();
expect(await page.getByText('Saved').isVisible()).toBe(true);`}
        afterNote="A web-first assertion retries. The test passes as soon as the message appears, and fails with a clear timeout if it never does."
        after={`await page.getByRole('button', { name: 'Save' }).click();
await expect(page.getByText('Saved')).toBeVisible();`}
      />
      <h3>Debugging and CI</h3>
      <ul>
        <li>
          The Atlas config sets <code>trace: 'on-first-retry'</code>. A <strong>trace</strong> is a recording of the
          test with DOM snapshots, network and console. Open it with <code>pnpm exec playwright show-trace</code>.
        </li>
        <li>
          <code>webServer</code> builds the app and starts <code>vite preview</code>, and reuses a running server on
          your machine.
        </li>
        <li>
          In CI there is one retry and <code>forbidOnly</code>, so a stray <code>test.only</code> fails the build.
        </li>
      </ul>
      <CodeBlock
        title="From apps/portal/e2e/smoke.spec.ts"
        code={`const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
await expect(nav.getByRole('link', { name: 'Customers' })).toBeVisible();
await expect(nav.getByRole('link', { name: 'Pipelines' })).toHaveCount(0);`}
      />
      <p>
        The demo above is a simulation of this idea in plain React. It is not Playwright, but the logic is the same:
        look again and again until the condition is true or the timeout ends.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'testing/playwright',
  track: 'testing',
  title: 'Playwright: locators and auto-waiting',
  summary:
    'Locators, auto-waiting, web-first assertions and traces, and why Atlas runs e2e tests on the production build.',
  sayIt: 'Use locators and web-first assertions: they retry until the page is ready, so there are no sleeps.',
  order: 50,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/e2e/smoke.spec.ts',
      note: 'Role locators, web-first assertions, an axe scan and a deep-link reload.',
    },
    {
      path: 'apps/portal/playwright.config.ts',
      note: 'webServer builds and previews the app; trace on first retry; Chromium only.',
    },
    {
      path: 'apps/portal/e2e/live-dashboard.spec.ts',
      note: 'A longer flow: streaming, pause, a dropped connection that reconnects, and axe.',
    },
    {
      path: 'apps/portal/e2e/segments.spec.ts',
      note: 'Waiting for slow mock requests and resolving a save conflict, with web-first assertions.',
    },
  ],
  questions: [
    {
      q: 'Why are Playwright tests less flaky than older browser tests?',
      a: 'Playwright waits for you. Before an action it checks that the element is visible, stable, enabled and receives events. Its expect assertions retry until they pass or time out. So you do not write sleeps or guess delays. Each test also gets a fresh browser context, which stops state leaking between tests.',
      pocket: 'Auto-waiting actions and retrying assertions, plus isolated contexts.',
    },
    {
      q: 'What is a locator and how is it different from an element handle?',
      a: 'A locator is a recipe for finding an element. It is evaluated again each time you use it, so it survives re-renders. An element handle points to one DOM node and can become stale when React replaces it. Locators are the recommended way. I build them with getByRole, getByLabel and getByText, like in React Testing Library.',
      pocket: 'A locator is a lazy, re-evaluated query; a handle can go stale.',
    },
    {
      q: 'Why run e2e tests against the production build?',
      a: 'The production build is what users get. It has minified code, split chunks, the real base path and the service worker. Bugs in these parts do not appear in the dev server. In Atlas, webServer runs pnpm build and then pnpm preview, and the tests open /atlas-cdp/. It is slower to start, but it tests the real thing.',
      pocket: 'It tests the real bundle, chunks, base path and service worker.',
    },
    {
      q: 'A Playwright test fails only in CI. How do you debug it?',
      a: 'I turn on traces, which Atlas does on the first retry, and download the trace from CI. It shows DOM snapshots, network calls and console logs for each step. Often the cause is a timing assumption, a missing wait on a state or different data. I fix it with a better locator or a web-first assertion, not a sleep.',
      pocket: 'Open the trace; fix the wait with a locator or assertion, not a sleep.',
    },
  ],
});

/**
 * WHAT   Lesson: what <StrictMode> does (double render, double effect mount, double ref
 *        callbacks, deprecation warnings), only in development, and why that finds real bugs.
 * WHY    "My effect runs twice!" is the most asked React question since React 18. The right
 *        answer is "good, fix the cleanup", not "remove Strict Mode".
 * TOPIC  React internals: development-only checks, purity, effect setup/cleanup symmetry,
 *        reusable state (the `<Activity>` component, stable since React 19.2).
 * HOW    A switch wraps the demo widget in its own <StrictMode>. The widget counts render calls
 *        (impure on purpose) and logs effect setup and cleanup. A second switch "forgets" the
 *        cleanup so the double mount exposes a leak.
 * TRADE-OFF  Double work in development only; production builds ignore StrictMode completely,
 *        so on the hosted Atlas site the numbers are single.
 * SAY IT "Strict Mode double-invokes render and mounts effects twice in development to surface impure renders and missing cleanups; it does nothing in production."
 * SEE    apps/portal/src/main.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button } from '@atlas/ui';
import { StrictMode, useEffect, useState } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { LogView, createLog } from './kit.tsx';

const log = createLog(12);
const counters = { renders: 0, subscriptions: 0 };

function Widget({ withCleanup }: { withCleanup: boolean }) {
  // eslint-disable-next-line react-hooks/immutability -- deliberate impure write to show double render calls.
  counters.renders += 1;
  const [count, setCount] = useState(0);

  useEffect(() => {
    counters.subscriptions += 1;
    log.push(`effect setup     (active subscriptions: ${counters.subscriptions})`);
    log.flush();
    if (!withCleanup) return;
    return () => {
      counters.subscriptions -= 1;
      log.push(`effect cleanup   (active subscriptions: ${counters.subscriptions})`);
      log.flush();
    };
  }, [withCleanup]);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
      <Button size="sm" onClick={() => setCount((c) => c + 1)}>
        Clicked {count} times
      </Button>
      <span className="text-muted-foreground">Each click is one update; watch the render calls.</span>
    </div>
  );
}

function Readout() {
  const [, force] = useState(0);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Badge tone="outline">render calls: {counters.renders}</Badge>
      <Badge tone="outline">active subscriptions: {counters.subscriptions}</Badge>
      <Button size="sm" variant="ghost" onClick={() => force((n) => n + 1)}>
        Refresh numbers
      </Button>
    </div>
  );
}

function Demo() {
  const [strict, setStrict] = useState(true);
  const [withCleanup, setWithCleanup] = useState(true);
  const [run, setRun] = useState(0);
  const widget = <Widget key={run} withCleanup={withCleanup} />;

  function remount() {
    counters.renders = 0;
    setRun((r) => r + 1);
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm">
        This build is{' '}
        <Badge tone={import.meta.env.DEV ? 'warning' : 'success'}>
          {import.meta.env.DEV ? 'development' : 'production'}
        </Badge>
        .{' '}
        {import.meta.env.DEV
          ? 'Strict Mode checks are active.'
          : 'Strict Mode checks are switched off in production builds, so you will see single calls here. Run pnpm dev to see the double calls.'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledSwitch
          label="Wrap the widget in <StrictMode>"
          checked={strict}
          onCheckedChange={(v) => {
            setStrict(v);
            remount();
          }}
        />
        <LabeledSwitch
          label="Effect returns a cleanup"
          checked={withCleanup}
          onCheckedChange={(v) => {
            setWithCleanup(v);
            remount();
          }}
          hint="Off: the double mount leaves 2 subscriptions instead of 1."
        />
      </div>
      {strict ? <StrictMode>{widget}</StrictMode> : widget}
      <Readout />
      <Button size="sm" variant="outline" className="justify-self-start" onClick={remount}>
        Remount the widget
      </Button>
      <LogView log={log} title="Effect log" />
      <Callout tone="pitfall">
        The Atlas app already renders inside StrictMode (see <code>main.tsx</code>), so in development even
        &ldquo;off&rdquo; here still shows double calls. The switch matters for apps without a root StrictMode.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        <code>&lt;StrictMode&gt;</code> is a development tool. It renders nothing visible and is removed from production
        builds. Inside it, React does extra work on purpose:
      </p>
      <ul>
        <li>
          <strong>Calls component functions twice</strong> (and initialisers, updaters, useMemo callbacks). An impure
          render shows different results or double side effects.
        </li>
        <li>
          <strong>Mounts every effect twice</strong> on first mount: setup, cleanup, setup. A missing or wrong cleanup
          now leaks visibly (two connections, two listeners).
        </li>
        <li>
          <strong>Runs ref callbacks twice</strong> on mount, for the same reason.
        </li>
        <li>
          Warns about legacy class APIs such as <code>UNSAFE_componentWillMount</code>. (String refs and{' '}
          <code>findDOMNode</code>, which it used to warn about, were removed in React 19.)
        </li>
      </ul>
      <CodeBlock
        title="Bug found by the double mount"
        code={`useEffect(() => {
  socket.on('event', handle);   // setup
  // missing: return () => socket.off('event', handle);
}, []);
// Strict Mode: two handlers -> every event handled twice in dev.
// Without Strict Mode the same bug appears later: after a fast refresh,
// or when React reuses state (Activity / back navigation).`}
      />
      <h3>Why React wants effects to survive a remount</h3>
      <p>
        React can keep state for UI that is hidden and shown again (the <code>&lt;Activity&gt;</code> component,
        stable since React 19.2, earlier called &ldquo;offscreen&rdquo;). Hiding it cleans up its effects and showing
        it runs them again, without losing state. Code that only works when
        mounted exactly once will break there, and Strict Mode simulates that today.
      </p>
      <Callout tone="tip">
        The fix is never &ldquo;use a ref to skip the second run&rdquo;. Write a cleanup that undoes the setup, or move
        the logic to an event handler if it reacts to a user action.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/strict-mode',
  track: 'react-internals',
  order: 12,
  title: 'Strict Mode',
  summary:
    'In development Strict Mode double-calls renders and mounts effects twice to reveal impure code and missing cleanups.',
  sayIt:
    'Strict Mode is a development-only check that renders twice and runs setup, cleanup, setup for effects, so impure renders and missing cleanups show up early; production is unaffected.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [{ path: 'apps/portal/src/main.tsx', note: 'The whole Atlas app renders inside StrictMode.' }],
  questions: [
    {
      q: 'Why does my effect run twice in development?',
      a: 'Because the app is in Strict Mode. On first mount React runs the effect, runs its cleanup, and runs it again, to check that the cleanup really undoes the setup. In production it runs once. The right reaction is to make sure setup and cleanup are symmetric, for example subscribe and unsubscribe, or fetch with an abort. Hiding the second run with a ref only hides bugs.',
      pocket: 'Strict Mode mounts, unmounts and remounts to test your cleanup.',
    },
    {
      q: 'What does Strict Mode check?',
      a: 'It double-invokes component bodies, state initialisers, updater functions and useMemo callbacks to expose impure rendering. It mounts effects and ref callbacks twice to expose missing cleanups. It also warns about legacy class lifecycles such as UNSAFE_componentWillMount. String refs and findDOMNode, which older versions warned about, are removed in React 19. All checks run only in development builds.',
      pocket: 'Double render, double effect mount, legacy API warnings, dev only.',
    },
    {
      q: 'Does Strict Mode slow down production?',
      a: 'No. StrictMode is a no-op in production builds; React skips all its checks there. The double rendering only exists in development, which is also why numbers measured in dev differ from production. Always profile performance with a production build or the profiling build.',
      pocket: 'No: it is removed in production, so profile production builds.',
    },
  ],
});

/**
 * WHAT   Lesson: `useTransition` / `startTransition`: mark an update as non-urgent so typing and
 *        clicks stay responsive while a slow render happens in the background.
 * WHY    Switching tabs or filters that render a heavy view freezes the page; transitions fix
 *        that without debounce timers.
 * TOPIC  React internals: concurrent rendering, transition lanes, interruptible render, isPending.
 * HOW    Three tabs; the "Customers" tab renders 250 slow rows (each blocks about 1 ms). With the
 *        switch off, a click freezes the page until the list is done. With it on, the click is
 *        a transition: the old tab stays visible and clickable, `isPending` dims it, and clicking
 *        another tab interrupts the slow render.
 * TRADE-OFF  A transition makes the update later and interruptible; it does not make the slow
 *        work cheaper. Controlled inputs must NOT be updated in a transition.
 * SAY IT "startTransition marks an update as interruptible, so urgent updates like typing run first and the old UI stays on screen until the new one is ready."
 * SEE    learn/react-internals/fiber-and-scheduling, learn/react-internals/use-deferred-value
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, cn } from '@atlas/ui';
import { memo, useState, useTransition } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { slowDown } from './kit.tsx';

type Tab = 'about' | 'customers' | 'contact';
const TAB_LABELS: Record<Tab, string> = { about: 'About', customers: 'Customers (slow)', contact: 'Contact' };

const SlowRow = memo(function SlowRow({ index }: { index: number }) {
  slowDown(1); // about 1 ms per row: 250 rows block for about 250 ms
  return <li className="text-xs text-muted-foreground">Customer #{index + 1}</li>;
});

const CustomersTab = memo(function CustomersTab() {
  return (
    <ul className="grid max-h-40 grid-cols-3 gap-x-4 overflow-auto sm:grid-cols-5" aria-label="Customer list">
      {Array.from({ length: 250 }, (_, index) => (
        <SlowRow key={index} index={index} />
      ))}
    </ul>
  );
});

function Demo() {
  const [tab, setTab] = useState<Tab>('about');
  const [useIt, setUseIt] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [clicks, setClicks] = useState(0);

  function select(next: Tab) {
    if (useIt) startTransition(() => setTab(next));
    else setTab(next);
  }

  return (
    <div className="grid gap-4">
      <LabeledSwitch
        label="Use startTransition for tab changes"
        checked={useIt}
        onCheckedChange={setUseIt}
        hint="Turn it off, click Customers, then quickly click Contact: the page freezes."
      />
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tabs">
        {(['about', 'customers', 'contact'] as const).map((key) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? 'primary' : 'outline'}
            aria-pressed={tab === key}
            onClick={() => select(key)}
          >
            {TAB_LABELS[key]}
          </Button>
        ))}
        {isPending ? <Badge tone="warning">isPending: rendering in the background…</Badge> : null}
      </div>
      <div className={cn('min-h-24 rounded-md border p-3 transition-opacity', isPending && 'opacity-60')}>
        {tab === 'about' ? (
          <p className="text-sm">Atlas is a study customer data platform. All data is invented.</p>
        ) : null}
        {tab === 'customers' ? <CustomersTab /> : null}
        {tab === 'contact' ? <p className="text-sm">Write to the study team (no real address).</p> : null}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setClicks((c) => c + 1)}>
          Urgent click test
        </Button>
        <span className="text-sm" aria-live="polite">
          Clicks: {clicks}
        </span>
      </div>
      <Callout tone="tip">
        With the transition, press &ldquo;Urgent click test&rdquo; while the badge shows: the count goes up at once
        because React interrupts the background render. Without it, your clicks wait until the slow list has finished.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        Every update has a priority. Typing and clicking are <strong>urgent</strong>: the user expects instant feedback.
        Showing the result of that input (a new tab, a filtered list) can wait a little. <code>startTransition</code>{' '}
        tells React which update can wait.
      </p>
      <CodeBlock
        title="The pattern"
        highlight={[4]}
        code={`const [isPending, startTransition] = useTransition();

function selectTab(next: Tab) {
  startTransition(() => setTab(next)); // a transition lane, not a sync lane
}
// isPending is true until the new tab has committed`}
      />
      <h3>What React does</h3>
      <ol>
        <li>The click is handled at once; the tab update is put on a transition lane.</li>
        <li>React renders the new tab with the concurrent work loop, yielding every few milliseconds.</li>
        <li>
          Meanwhile the old UI stays on screen and stays interactive; <code>isPending</code> lets you show it is stale.
        </li>
        <li>
          If an urgent update arrives, React pauses or throws away the transition render and handles the urgent one
          first.
        </li>
        <li>When the new tree is complete, React commits it in one go.</li>
      </ol>
      <h3>Rules</h3>
      <ul>
        <li>
          The function you pass should call <code>setState</code> synchronously. Since React 19 it can also be async (an
          &ldquo;Action&rdquo;), and <code>isPending</code> stays true until it finishes. But a <code>setState</code>{' '}
          after an <code>await</code> is not marked as a transition: wrap it in <code>startTransition</code> again.
        </li>
        <li>
          Do not update a controlled input&apos;s value in a transition: the text box would lag. Keep the input urgent,
          defer the result.
        </li>
        <li>A transition that suspends keeps the old UI instead of showing the nearest Suspense fallback.</li>
      </ul>
      <Callout tone="pitfall">
        A transition does not help if one single component is slow: React can only yield <em>between</em> components.
        Split the work into many small components (as the 250 rows here) or move it to a worker.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/use-transition',
  track: 'react-internals',
  order: 6,
  title: 'useTransition',
  summary:
    'Mark an update as non-urgent so React can render it in the background, keep the old UI, and interrupt it for urgent input.',
  sayIt:
    'startTransition puts an update on a low-priority lane, so React renders it interruptibly while the old UI stays interactive, and isPending tells me to show it is updating.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/pages/LearnHomePage.tsx',
      note: 'The lesson search uses the sibling hook, useDeferredValue, for the same reason.',
    },
    {
      path: 'docs/ARCHITECTURE.md',
      note: 'Section 9 (performance plan) names useTransition for tab changes. The app code does not call it yet; this demo is the working example.',
    },
  ],
  questions: [
    {
      q: 'What problem does useTransition solve?',
      a: 'Some state updates cause expensive renders, like switching to a heavy tab. Normally React renders them synchronously, so input freezes until the render ends. useTransition marks the update as non-urgent. React renders it in the background, can interrupt it for urgent updates like typing, and keeps showing the old UI until the new one is ready. isPending lets you show a hint that it is working.',
      pocket: 'It keeps the app responsive by making heavy updates interruptible.',
    },
    {
      q: 'How is a transition different from debouncing?',
      a: 'A debounce waits a fixed time before doing any work, even on a fast machine, and then the work still blocks the thread. A transition starts rendering at once but at a lower priority and yields to the browser, so fast devices finish quickly and slow devices stay responsive. A transition is also interrupted and restarted when new input arrives, so there is no stale work. For network requests you may still debounce to save requests.',
      pocket: 'Debounce delays work; a transition does it now but interruptibly.',
    },
    {
      q: 'What is the difference between useTransition and useDeferredValue?',
      a: 'Both use the same transition priority. useTransition wraps the code that sets state, so you need access to the setter. useDeferredValue wraps a value you receive, for example a prop or a value from a hook you do not control, and gives you a version that lags behind during heavy renders. Use useTransition when you own the update and useDeferredValue when you only have the value.',
      pocket: 'Own the setter: useTransition. Only have the value: useDeferredValue.',
    },
  ],
});

/**
 * WHAT   Lesson: Suspense and the React 19 `use` hook: a component "waits" for a promise by
 *        suspending, the nearest <Suspense> shows a fallback, and an error boundary catches a rejection.
 * WHY    Loading states written by hand (isLoading flags in every component) are repetitive and
 *        cause waterfalls and layout jumps. Suspense moves "what to show while waiting" up the tree.
 * TOPIC  React internals: suspending (throwing a promise), Suspense boundaries, `use(promise)`,
 *        promise caching, transitions that keep old UI instead of showing a fallback.
 * HOW    The demo "fetches" a customer profile with a fake delay. `use(promise)` reads it. The
 *        promise comes from a cache keyed by the request, so every render gets the SAME promise.
 *        Switches: make the request fail, and switch customers inside a transition.
 * TRADE-OFF  In Atlas we fetch with TanStack Query; Suspense-first data loading needs a cache
 *        (a framework, a query library) because a promise must not be created during render.
 * SAY IT "A component suspends by reading a pending promise with use(); React shows the nearest Suspense fallback, and a transition keeps the old UI instead."
 * SEE    apps/portal/src/app/router.tsx (lazy routes suspend while their chunk loads)
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, ErrorState, Label, Skeleton } from '@atlas/ui';
import { Component, Suspense, use, useId, useState, useTransition, type ReactNode } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

interface Profile {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly tier: string;
}

const PROFILES: Record<string, Profile> = {
  c1: { id: 'c1', name: 'Amal Haddad', city: 'Dubai', tier: 'Gold' },
  c2: { id: 'c2', name: 'Faris Nasser', city: 'Doha', tier: 'Silver' },
  c3: { id: 'c3', name: 'Huda Saleh', city: 'Muscat', tier: 'Bronze' },
};

// WHY a cache: use() needs the SAME promise object on every render. A promise created during
// render would be new each time, so React would suspend forever.
const cache = new Map<string, Promise<Profile>>();
function fetchProfile(id: string, delayMs: number, fail: boolean, attempt: number): Promise<Profile> {
  const key = `${id}|${delayMs}|${fail}|${attempt}`;
  let promise = cache.get(key);
  if (!promise) {
    promise = new Promise<Profile>((resolve, reject) => {
      window.setTimeout(() => {
        const profile = PROFILES[id];
        if (fail || !profile) reject(new Error(`GET /api/customers/${id} failed (simulated 503)`));
        else resolve(profile);
      }, delayMs);
    });
    cache.set(key, promise);
  }
  return promise;
}

function ProfileCard({ promise }: { promise: Promise<Profile> }) {
  // use() suspends while pending, throws to the error boundary when rejected, returns the value when done.
  const profile = use(promise);
  return (
    <div className="grid gap-1 rounded-md border p-3 text-sm">
      <strong>{profile.name}</strong>
      <span>City: {profile.city}</span>
      <span>
        Tier: <Badge tone="primary">{profile.tier}</Badge>
      </span>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-2 rounded-md border p-3" role="status" aria-label="Loading profile">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-3 w-20" />
    </div>
  );
}

/** A tiny error boundary whose fallback can ask the parent to retry. */
class ProfileBoundary extends Component<{ children: ReactNode; onRetry: () => void }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
  override render() {
    if (this.state.error) {
      return (
        <ErrorState
          title="Could not load the profile"
          description={this.state.error.message}
          onRetry={() => {
            this.setState({ error: null });
            this.props.onRetry();
          }}
        />
      );
    }
    return this.props.children;
  }
}

function Demo() {
  const [id, setId] = useState('c1');
  const [delay, setDelay] = useState(1200);
  const [fail, setFail] = useState(false);
  const [useTransitionSwitch, setUseTransitionSwitch] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [isPending, startTransition] = useTransition();
  const delayId = useId();
  const promise = fetchProfile(id, delay, fail, attempt);

  function choose(next: string) {
    if (useTransitionSwitch) startTransition(() => setId(next));
    else setId(next);
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={delayId}>Fake network delay: {delay} ms</Label>
          <input
            id={delayId}
            type="range"
            min={200}
            max={3000}
            step={100}
            value={delay}
            onChange={(e) => setDelay(Number(e.target.value))}
            className="accent-(--color-primary)"
          />
        </div>
        <LabeledSwitch label="Make the request fail" checked={fail} onCheckedChange={setFail} />
        <LabeledSwitch
          label="Switch customers in a transition"
          checked={useTransitionSwitch}
          onCheckedChange={setUseTransitionSwitch}
          hint="On: the old card stays visible (dimmed) instead of the skeleton."
        />
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Customer">
        {Object.values(PROFILES).map((profile) => (
          <Button
            key={profile.id}
            size="sm"
            variant={id === profile.id ? 'primary' : 'outline'}
            aria-pressed={id === profile.id}
            onClick={() => choose(profile.id)}
          >
            {profile.name}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={() => setAttempt((a) => a + 1)}>
          Refetch
        </Button>
        {isPending ? <Badge tone="warning">transition pending</Badge> : null}
      </div>
      <div className={isPending ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        <ProfileBoundary onRetry={() => setAttempt((a) => a + 1)}>
          <Suspense fallback={<ProfileSkeleton />}>
            <ProfileCard promise={promise} />
          </Suspense>
        </ProfileBoundary>
      </div>
      <Callout tone="tip">
        Without the transition, every switch replaces the card with the skeleton (a jarring flash). With it, React keeps
        the old card, because a transition is allowed to wait, and only commits when the new data is ready.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        <strong>Suspense</strong> lets a component say &ldquo;I cannot render yet&rdquo;. Internally the component
        throws (React 19: <code>use()</code> handles this for you). React catches it, finds the nearest{' '}
        <code>&lt;Suspense&gt;</code> above, and shows its <code>fallback</code>. When the promise settles, React tries
        the render again.
      </p>
      <CodeBlock
        title="Reading data with use()"
        highlight={[2, 7]}
        code={`function ProfileCard({ promise }: { promise: Promise<Profile> }) {
  const profile = use(promise); // pending -> suspend, rejected -> throw, fulfilled -> value
  return <h2>{profile.name}</h2>;
}

<ErrorBoundary fallback={<ErrorState />}>
  <Suspense fallback={<ProfileSkeleton />}>
    <ProfileCard promise={profilePromise} />
  </Suspense>
</ErrorBoundary>`}
      />
      <h3>Key ideas</h3>
      <ul>
        <li>
          <strong>Boundaries decide the loading UI.</strong> One boundary around a panel shows one skeleton for all its
          parts, instead of many spinners popping in.
        </li>
        <li>
          <strong>The promise must be cached.</strong> Create it in a loader, an event handler, a cache or a library,
          not in the render body. <code>use</code> may be called inside conditions, unlike other hooks.
        </li>
        <li>
          <strong>Transitions keep old UI.</strong> If an update inside <code>startTransition</code> suspends, React
          keeps showing what is already on screen instead of falling back to the skeleton.
        </li>
        <li>
          <strong>Errors go to error boundaries.</strong> A rejected promise is thrown during render, like any render
          error.
        </li>
        <li>
          <strong>Code splitting is the same mechanism.</strong> <code>React.lazy</code> and lazy routes suspend while a
          chunk loads.
        </li>
      </ul>
      <Callout tone="pitfall">
        Suspense does not stop waterfalls. If a parent suspends on its data and its child starts its own fetch only when
        it first renders, the child&apos;s request waits for the parent&apos;s request to finish. Start requests early
        (in a loader or an event handler) and pass the promises down.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/suspense-and-use',
  track: 'react-internals',
  order: 8,
  title: 'Suspense and use',
  summary:
    'A component suspends on a pending promise; the nearest Suspense shows a fallback; transitions keep the old UI instead.',
  sayIt:
    'With use(promise) a component suspends while data loads, the nearest Suspense boundary shows the fallback and an error boundary handles rejection; the promise must come from a cache, and a transition keeps the old UI on screen.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'apps/portal/src/app/router.tsx', note: 'Lazy routes: React Router suspends while a feature chunk loads.' },
    {
      path: 'apps/portal/src/features/learn/pages/LessonPage.tsx',
      note: 'Each demo sits in Suspense (React Flow demos load lazily) inside an error boundary.',
    },
  ],
  questions: [
    {
      q: 'How does Suspense work under the hood?',
      a: 'When a component cannot render because data or code is not ready, it suspends: it throws, and with use() React does this for you when the promise is pending. React catches it during the render phase and looks for the nearest Suspense boundary above. That boundary renders its fallback, and React subscribes to the promise. When the promise resolves, React retries the render of that subtree.',
      pocket: 'A suspended render throws; the nearest boundary shows its fallback until the promise settles.',
    },
    {
      q: 'Why must the promise passed to use() be cached?',
      a: 'React identifies the pending work by the promise object. If the component creates a new promise during render, each retry produces a different, pending promise, so the component suspends again and never finishes. The promise must be created outside render and kept stable: in a route loader, an event handler, a module-level cache, or a library like TanStack Query. Then every retry reads the same, eventually fulfilled promise.',
      pocket: 'A new promise per render means suspending forever.',
    },
    {
      q: 'How do transitions change what Suspense shows?',
      a: 'If an update that is not in a transition suspends, React replaces the content with the nearest fallback. If the update is in a transition, React is allowed to wait, so it keeps the current UI on screen and shows isPending. This avoids replacing already visible content with a skeleton, for example when switching tabs. Content that appears for the first time still shows its fallback.',
      pocket: 'In a transition React keeps old content instead of showing the fallback.',
    },
    {
      q: 'Where do you put Suspense boundaries?',
      a: 'Place them where a loading state makes sense to the user, usually around a page section or panel that loads together. Too few boundaries means one slow part blanks the whole page. Too many means many spinners popping in at different times. Pair each important boundary with an error boundary so a failure stays local.',
      pocket: 'One boundary per meaningful loading region, paired with an error boundary.',
    },
  ],
});

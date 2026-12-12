/**
 * WHAT   Lesson: code splitting with `React.lazy`, `Suspense` and dynamic `import()`.
 * WHY    The first page load should only download the code the first page needs. Heavy features
 *        (editors, charts, a mock server) should load when someone asks for them.
 * TOPIC  `React.lazy`; `Suspense`; dynamic import; route-level splitting; Vite named chunks.
 * HOW    `import('./file')` returns a promise and tells the bundler "make this file its own chunk".
 *        `lazy` wraps that promise as a component. While it loads, `Suspense` shows a fallback.
 *        The demo loads a panel only after a click, and measures the time with `performance.now`.
 * TRADE-OFF  Each chunk is one more request and a short wait the first time. We split at routes,
 *        where a wait is expected, not inside small components.
 * SAY IT "I split at the route, so the first load carries only the first page."
 * SEE    apps/portal/vite.config.ts, apps/portal/src/app/router.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Spinner } from '@atlas/ui';
import { lazy, Suspense, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

// WHY module scope: `lazy` must be called once. Inside a component it would create a new
// component type on every render, and React would throw the loaded panel away each time.
const HeavyPanel = lazy(() => import('./code-splitting.chunk.tsx'));

function Demo() {
  const [shown, setShown] = useState(false);
  // How long the click-to-ready took, in ms, measured here. null = not measured yet.
  const [loadMs, setLoadMs] = useState<number | null>(null);
  const [loads, setLoads] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    // PITFALL: never call performance.now() during render. Handlers and effects are the right place.
    const started = performance.now();
    // The same import() as in `lazy`. The browser fetches the file once and caches it, so
    // `lazy` below gets the already-started request.
    import('./code-splitting.chunk.tsx').then(
      () => {
        setLoadMs(performance.now() - started);
        setLoads((n) => n + 1);
      },
      (e: unknown) => setError(e instanceof Error ? e.message : 'The chunk failed to load.'),
    );
    setShown(true);
  };

  return (
    <DemoFrame
      title="Load a heavy panel on demand"
      instructions="Click 'Load the heavy panel'. The first click fetches a separate file; hide the panel and load again to see the cached time."
    >
      <Toolbar label="Panel controls">
        <Button size="sm" onClick={load} disabled={shown}>
          Load the heavy panel
        </Button>
        <Button size="sm" variant="outline" onClick={() => setShown(false)} disabled={!shown}>
          Hide the panel
        </Button>
        <Badge tone={shown ? 'success' : 'neutral'}>{shown ? 'panel mounted' : 'panel not loaded'}</Badge>
      </Toolbar>
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat
          label="Click to ready (measured)"
          value={loadMs === null ? 'not loaded yet' : `${loadMs.toFixed(1)} ms`}
        />
        <Stat label="Times loaded" value={loads} />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {shown ? (
        <Suspense fallback={<Spinner label="Loading the heavy panel" />}>
          <HeavyPanel />
        </Suspense>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nothing here yet. The panel&apos;s code has not been downloaded.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Honest note: with the dev server the file is a single module request on localhost, so the time is very small. A
        production build on a real network shows a larger number. The demo only reports what it measures.
      </p>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A bundler normally joins all your code into one file. A big app then makes every visitor download code for pages
        they may never open. <strong>Code splitting</strong> cuts the code into chunks and loads a chunk only when it is
        needed.
      </p>
      <h3>The three parts</h3>
      <ul>
        <li>
          <strong>
            <code>import(&apos;./file&apos;)</code>
          </strong>
          : a dynamic import. It returns a promise, and it tells the bundler to build that file as its own chunk.
        </li>
        <li>
          <strong>
            <code>React.lazy</code>
          </strong>
          : turns that promise into a component. The file must have a <em>default export</em>.
        </li>
        <li>
          <strong>
            <code>Suspense</code>
          </strong>
          : shows a fallback while the lazy component is not ready. Put it where a loading state makes sense.
        </li>
      </ul>
      <CodeBlock
        title="The pattern"
        code={`// Module scope, once.
const HeavyPanel = lazy(() => import('./code-splitting.chunk.tsx'));

<Suspense fallback={<Spinner label="Loading" />}>
  {open ? <HeavyPanel /> : null}
</Suspense>`}
      />
      <Compare
        beforeNote="A static import: the heavy code is in the first download, even if the reader never opens it."
        before={`import { HeavyPanel } from './HeavyPanel';
// The panel and all its libraries ship in the main bundle.`}
        afterNote="A dynamic import: the code is fetched on the first click and cached after."
        after={`const HeavyPanel = lazy(() => import('./HeavyPanel'));
// A separate chunk; the main bundle stays small.`}
      />
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <strong>Route level.</strong> Each feature manifest lists routes with <code>lazy</code>, for example{' '}
          <code>{"lazy: () => import('./pages/LessonPage.tsx')"}</code> in the Learn feature. The router calls it when
          the URL matches, so each feature is its own chunk. The app shell&apos;s router uses the same idea for the
          sign-in page and the home page. Note: this is React Router&apos;s route <code>lazy</code>, not{' '}
          <code>React.lazy</code>. The module exports a named <code>Component</code> (and may export a loader), not a
          default export, and the router waits for it before it renders the route.
        </li>
        <li>
          <strong>Named chunks.</strong> <code>vite.config.ts</code> uses Rolldown&apos;s{' '}
          <code>codeSplitting.groups</code> to put React Flow, ECharts and the d3 force code into named chunks, so they
          load only with the features that import them and cache well.
        </li>
        <li>
          <strong>The mock back end.</strong> <code>main.tsx</code> loads the MSW worker with a dynamic{' '}
          <code>import()</code>, so it is its own lazy chunk.
        </li>
      </ul>
      <p>
        Split where a short wait is natural: routes, dialogs, rarely used tools. Do not split small components; the
        extra request costs more than the code saves.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'performance/code-splitting',
  track: 'performance',
  title: 'Code splitting: lazy, Suspense and chunks',
  summary:
    'Load heavy code only when the reader asks for it, using dynamic import, React.lazy and Suspense, and measure how long it takes.',
  sayIt: 'I split at the route, so the first load carries only the first page.',
  order: 30,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'apps/portal/vite.config.ts', note: 'Named chunks for heavy libraries; chunk size limit; analyze mode.' },
    { path: 'apps/portal/src/shared/feature/manifest.ts', note: 'A feature manifest lists lazy routes.' },
    { path: 'apps/portal/src/app/router.tsx', note: 'Lazy route objects: `lazy: () => import(...)`.' },
    { path: 'apps/portal/src/features/learn/index.ts', note: 'The whole Learn feature is one lazy route chunk.' },
  ],
  questions: [
    {
      q: 'What is code splitting and why do it?',
      a: 'It means cutting the build into several files and loading each one only when needed. The first page then downloads less code, so it starts faster. The rest loads on demand, for example when the user opens a route or a heavy tool. A dynamic import() tells the bundler where to cut.',
      pocket: 'Ship the first page only; load other code on demand with import().',
    },
    {
      q: 'How do React.lazy and Suspense work together?',
      a: 'React.lazy takes a function that returns a dynamic import and gives back a component. When it renders for the first time, it starts the import and suspends. The nearest Suspense boundary above it shows its fallback until the promise resolves. Then React renders the real component. The module must have a default export.',
      pocket: 'lazy suspends while the import loads; Suspense shows the fallback.',
    },
    {
      q: 'Where should you split, and where not?',
      a: 'I split at routes first, because users expect a short wait there. I also split rarely used heavy tools, like an editor or a chart library. I do not split tiny components, because the extra request and the loading flicker cost more than they save. I check the bundle analyzer to find what is really big.',
      pocket: 'Split routes and heavy rare tools, not small components.',
    },
    {
      q: 'What happens if a chunk fails to load?',
      a: 'The dynamic import rejects, and the lazy component throws that error when it renders. An error boundary above it can catch it and offer a retry. This happens after a new deploy, when the old file names no longer exist, or when the network drops. A common fix is to reload the page once and to cache chunks with hashed names.',
      pocket: 'The import rejects; catch it with an error boundary and offer a retry.',
    },
  ],
});

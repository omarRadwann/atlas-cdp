/**
 * WHAT   Lesson: error boundaries: what they catch (render, lifecycle, effects, use() rejections),
 *        what they do not catch (event handlers, timers), where to place them, and how to reset them.
 * WHY    One thrown error without a boundary unmounts the WHOLE React tree: a blank page.
 * TOPIC  React internals: getDerivedStateFromError, componentDidCatch, the commit-phase unwind,
 *        reset by key, routing async errors into a boundary.
 * HOW    Three widgets, each can throw in a different place. A switch moves the boundary from
 *        "one per widget" to "one around all widgets", so the reader sees how much UI a single
 *        error takes down. Async errors are caught and rethrown during render with a setState updater.
 * TRADE-OFF  Boundaries are still class components; libraries such as react-error-boundary wrap
 *        them in a nicer API. We write a small one to show the mechanism.
 * SAY IT "An error boundary catches errors thrown while rendering its subtree and shows a fallback; event handler and async errors need try/catch, or a setState that rethrows them in render."
 * SEE    apps/portal/src/features/learn/components/DemoBoundary.tsx, apps/portal/src/app/errors/RouteErrorBoundary.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Button, ErrorState } from '@atlas/ui';
import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { LogView, createLog } from './kit.tsx';

const log = createLog(10);

interface BoundaryProps {
  name: string;
  children: ReactNode;
}
interface BoundaryState {
  error: Error | null;
  resetKey: number;
}

/** A minimal error boundary: fallback with a "Try again" that remounts the children. */
class Boundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { error: null, resetKey: 0 };

  // Render phase: decide what to show. Must be pure.
  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  // Commit phase: side effects such as logging to a monitoring service.
  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    log.push(`[${this.props.name}] caught: ${error instanceof Error ? error.message : String(error)}`);
    if (info.componentStack) log.push(`  component stack starts at:${info.componentStack.split('\n')[1] ?? ''}`);
    log.flush();
  }

  override render() {
    if (this.state.error) {
      return (
        <ErrorState
          title={`${this.props.name} failed`}
          description={this.state.error.message}
          onRetry={() => this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }))}
        />
      );
    }
    return <div key={this.state.resetKey}>{this.props.children}</div>;
  }
}

function RenderBomb() {
  const [explode, setExplode] = useState(false);
  if (explode) throw new Error('Thrown during render');
  return (
    <Button size="sm" variant="danger" onClick={() => setExplode(true)}>
      Throw in render
    </Button>
  );
}

function EffectBomb() {
  const [explode, setExplode] = useState(false);
  useEffect(() => {
    if (explode) throw new Error('Thrown inside useEffect');
  }, [explode]);
  return (
    <Button size="sm" variant="danger" onClick={() => setExplode(true)}>
      Throw in an effect
    </Button>
  );
}

function AsyncBomb() {
  const [, setState] = useState(0);
  const [note, setNote] = useState('');
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            try {
              throw new Error('Thrown in a click handler');
            } catch (error) {
              // A boundary would NOT see this: event handlers run outside rendering.
              setNote(`Handled with try/catch: ${(error as Error).message}. The boundary never saw it.`);
            }
          }}
        >
          Throw in a click handler
        </Button>
        <Button
          size="sm"
          variant="danger"
          onClick={() => {
            window.setTimeout(() => {
              const error = new Error('Async failure, rethrown during render');
              // The trick: a state updater runs during the next render, so throwing there
              // sends the async error to the nearest boundary.
              setState(() => {
                throw error;
              });
            }, 300);
          }}
        >
          Async error to boundary
        </Button>
      </div>
      {note ? (
        <p className="text-sm" role="status">
          {note}
        </p>
      ) : null}
    </div>
  );
}

const WIDGETS = [
  { name: 'Render widget', element: <RenderBomb /> },
  { name: 'Effect widget', element: <EffectBomb /> },
  { name: 'Async widget', element: <AsyncBomb /> },
] as const;

function Demo() {
  const [perWidget, setPerWidget] = useState(true);
  const [run, setRun] = useState(0);
  const cards = WIDGETS.map((widget) => (
    <div key={widget.name} className="grid gap-2 rounded-md border p-3">
      <h3 className="text-sm font-semibold">{widget.name}</h3>
      {perWidget ? <Boundary name={widget.name}>{widget.element}</Boundary> : widget.element}
    </div>
  ));
  return (
    <div className="grid gap-4" key={run}>
      <LabeledSwitch
        label="One boundary per widget"
        checked={perWidget}
        onCheckedChange={(value) => {
          setPerWidget(value);
          setRun((r) => r + 1);
        }}
        hint="Off: one boundary around all three, so one error hides everything."
      />
      {perWidget ? (
        <div className="grid gap-3 md:grid-cols-3">{cards}</div>
      ) : (
        <Boundary name="Whole panel">
          <div className="grid gap-3 md:grid-cols-3">{cards}</div>
        </Boundary>
      )}
      <LogView log={log} title="componentDidCatch log" />
      <Callout tone="info">
        In development React also prints caught errors to the console. That is expected; the page keeps working.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        If a component throws while React renders it and nothing catches the error, React (since version 16) unmounts the whole root.
        The user sees a blank page. An <strong>error boundary</strong> is a class component that catches errors from its
        subtree and renders a fallback instead.
      </p>
      <CodeBlock
        title="The two methods"
        highlight={[2, 5]}
        code={`class Boundary extends Component<Props, State> {
  static getDerivedStateFromError(error: unknown) { // render phase: choose the fallback
    return { error };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) { // commit phase: log it
    reportToMonitoring(error, info.componentStack);
  }
  render() { return this.state.error ? <Fallback /> : this.props.children; }
}`}
      />
      <h3>What a boundary catches, and what it does not</h3>
      <ul>
        <li>
          Caught: errors in rendering, in class lifecycle methods, in effects, in ref callbacks, and rejected promises
          read with <code>use()</code>.
        </li>
        <li>
          Not caught: errors in event handlers, timeouts and promises you did not read with <code>use</code>, errors in
          the boundary itself, and server rendering errors.
        </li>
      </ul>
      <p>
        For event handlers use <code>try/catch</code> and show an error state. To send an async error to a boundary,
        call <code>setState(() =&gt; &#123; throw error; &#125;)</code>: the updater runs during render, so the boundary
        sees it.
      </p>
      <h3>Placement and reset</h3>
      <ul>
        <li>
          Route level: a page fails but the app shell and navigation stay (Atlas: <code>RouteErrorBoundary</code>).
        </li>
        <li>
          Widget level: a broken chart does not hide the rest of the dashboard (Atlas: <code>DemoBoundary</code> per
          lesson demo).
        </li>
        <li>Reset: clear the error state and change a key so the children remount with fresh state.</li>
      </ul>
      <Callout tone="pitfall">
        A reset that remounts the same broken input fails again at once. Reset after something changed: a retry of the
        request, different props, or a route change.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/error-boundaries',
  track: 'react-internals',
  order: 9,
  title: 'Error boundaries',
  summary:
    'Catch render-time errors in a subtree, show a fallback, log them, and reset; handle event and async errors yourself.',
  sayIt:
    'Error boundaries catch errors thrown while rendering their subtree, including effects and use() rejections, but not event handlers or timers; I place them per route and per widget and reset them by changing a key.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/app/errors/RouteErrorBoundary.tsx',
      note: 'Route-level boundary: a failing page keeps the shell visible.',
    },
    {
      path: 'apps/portal/src/features/learn/components/DemoBoundary.tsx',
      note: 'Widget-level boundary with reset-by-key around every lesson demo.',
    },
  ],
  questions: [
    {
      q: 'What does an error boundary catch, and what does it not catch?',
      a: 'It catches errors thrown while React renders its children: in function bodies, class lifecycle methods, effects, ref callbacks, and rejected promises read with use. It does not catch errors in event handlers, because those run outside rendering, or in timers and unawaited promises. It also does not catch errors in itself; that goes to the next boundary up. For handlers you use try/catch and set an error state.',
      pocket: 'Render-time errors yes; handlers and async callbacks no.',
    },
    {
      q: 'Why are error boundaries still class components?',
      a: 'They rely on getDerivedStateFromError and componentDidCatch, and there is no hook equivalent yet. getDerivedStateFromError runs in the render phase to switch to the fallback; componentDidCatch runs in the commit phase for side effects like logging. Teams usually write one class, or use react-error-boundary, and use it everywhere with a function-component API.',
      pocket: 'There is no hook for catching render errors yet.',
    },
    {
      q: 'How do you send an error from async code to an error boundary?',
      a: 'Catch the error in the async code and call a state setter with an updater function that throws it. The updater runs during the next render of that component, so the throw happens in the render phase and the nearest boundary catches it. With React 19 and use(), rejected promises reach the boundary automatically. TanStack Query has a throwOnError option for the same purpose.',
      pocket: 'setState(() => { throw error }) rethrows it during render.',
    },
  ],
});

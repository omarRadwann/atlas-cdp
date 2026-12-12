/**
 * WHAT   Lesson: Redux Toolkit for global client state, with middleware, listeners and selectors.
 * WHY    Atlas keeps session, feature flags and toasts in one store: they are read everywhere,
 *        change rarely, and benefit from an action log.
 * TOPIC  Redux Toolkit: `createSlice`, `prepare`, `configureStore`, custom middleware,
 *        listener middleware, `createSelector`, typed hooks.
 * HOW    The demo builds its own small store (a toast slice). A logging middleware writes every
 *        action to a log. A listener removes each toast after 3 seconds. A memoized selector counts
 *        error toasts, and RenderCounters show which components re-render.
 * TRADE-OFF  Redux has more ceremony than Zustand, so we keep it for state that is truly global.
 * SAY IT "Reducers stay pure; side effects go in middleware or listeners; components select the smallest value."
 * SEE    apps/portal/src/app/store/store.ts, apps/portal/src/app/store/listeners.ts, learn/state/zustand
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Switch } from '@atlas/ui';
import {
  configureStore,
  createListenerMiddleware,
  createSelector,
  createSlice,
  isAction,
  nanoid,
  type Middleware,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { useEffect, useState } from 'react';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, RenderCounter, Toolbar } from '../../components/index.ts';

type Tone = 'info' | 'error';
interface DemoToast {
  readonly id: string;
  readonly text: string;
  readonly tone: Tone;
}
interface DemoSliceState {
  toasts: DemoToast[];
  /** An unrelated counter, used to show that other components do not re-render. */
  ticks: number;
}

const initialState: DemoSliceState = { toasts: [], ticks: 0 };

const demoSlice = createSlice({
  name: 'demo',
  initialState,
  reducers: {
    addToast: {
      reducer: (state, action: PayloadAction<DemoToast>) => {
        // Immer lets us "push" here; RTK turns it into an immutable update.
        state.toasts.push(action.payload);
      },
      // WHY prepare: the random id is made here so the reducer stays pure.
      prepare: (text: string, tone: Tone) => ({ payload: { id: nanoid(5), text, tone } }),
    },
    dismissToast: (state, action: PayloadAction<string>) => {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    tick: (state) => {
      state.ticks += 1;
    },
  },
});
const { addToast, dismissToast, tick } = demoSlice.actions;

/** A tiny logging middleware: sees every action before the reducer does. */
function createLogger(onLog: (line: string) => void): Middleware {
  return () => (next) => (action) => {
    if (isAction(action)) {
      const payload = typeof action === 'object' && 'payload' in action ? JSON.stringify(action.payload) : '';
      onLog(`action ${action.type} ${payload}`.trim());
    }
    return next(action);
  };
}

function createDemoStore(onLog: (line: string) => void) {
  const listener = createListenerMiddleware();
  const store = configureStore({
    reducer: { demo: demoSlice.reducer },
    // WHY prepend: the listener middleware must run before middleware that may stop actions.
    middleware: (getDefault) => getDefault().prepend(listener.middleware).concat(createLogger(onLog)),
  });
  return { store, listener };
}
type DemoStore = ReturnType<typeof createDemoStore>['store'];
type DemoState = ReturnType<DemoStore['getState']>;
type DemoDispatch = DemoStore['dispatch'];

// Typed hooks, like apps/portal/src/app/store/hooks.ts.
const useDemoSelector = useSelector.withTypes<DemoState>();
const useDemoDispatch = useDispatch.withTypes<DemoDispatch>();

const selectToasts = (state: DemoState) => state.demo.toasts;
const selectTicks = (state: DemoState) => state.demo.ticks;

/** Builds a memoized selector and a counter of how often it really computed. */
function createErrorCountSelector() {
  const stats = { computes: 0 };
  const selector = createSelector([selectToasts], (toasts) => {
    // The counter is only for the demo. A real selector has no side effect.
    stats.computes += 1;
    return toasts.filter((t) => t.tone === 'error').length;
  });
  return { stats, selector };
}
type ErrorCountSelector = ReturnType<typeof createErrorCountSelector>['selector'];

function ToastList() {
  const toasts = useDemoSelector(selectToasts);
  const dispatch = useDemoDispatch();
  return (
    <div className="grid gap-1 rounded-md border bg-background p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong>ToastList</strong>
        <RenderCounter label="Renders" />
      </div>
      {toasts.length === 0 ? <span className="text-muted-foreground">No toasts.</span> : null}
      <ul className="grid gap-1" aria-label="Toasts">
        {toasts.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2">
            <span>
              <Badge tone={t.tone === 'error' ? 'danger' : 'neutral'}>{t.tone}</Badge> {t.text}
            </span>
            <Button size="sm" variant="ghost" onClick={() => dispatch(dismissToast(t.id))}>
              Dismiss
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ErrorCount({ selector }: { selector: ErrorCountSelector }) {
  const errors = useDemoSelector(selector);
  return (
    <div className="grid gap-1 rounded-md border bg-background p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong>ErrorCount (memoized selector)</strong>
        <RenderCounter label="Renders" />
      </div>
      <span>Error toasts: {errors}</span>
    </div>
  );
}

function TickView() {
  const ticks = useDemoSelector(selectTicks);
  return (
    <div className="grid gap-1 rounded-md border bg-background p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong>TickView (selects ticks only)</strong>
        <RenderCounter label="Renders" />
      </div>
      <span>Ticks: {ticks}</span>
    </div>
  );
}

function StatePanel() {
  const demo = useDemoSelector((state) => state.demo);
  return <CodeBlock title="Store state (live)" code={JSON.stringify(demo, null, 2)} />;
}

function Demo() {
  const [log, setLog] = useState<string[]>([]);
  const append = (line: string) => setLog((lines) => [...lines, line].slice(-40));
  const [bundle] = useState(() => createDemoStore(append));
  const [selectorBundle] = useState(createErrorCountSelector);
  const [autoDismiss, setAutoDismiss] = useState(true);
  const [counter, setCounter] = useState(1);

  // The listener is registered in an effect and removed on cleanup, so no timer outlives the demo.
  useEffect(() => {
    if (!autoDismiss) return undefined;
    const stop = bundle.listener.startListening({
      actionCreator: addToast,
      effect: async (action, api) => {
        // api.delay is cancelled automatically when the listener is removed.
        await api.delay(3000);
        api.dispatch(dismissToast(action.payload.id));
      },
    });
    return () => stop({ cancelActive: true });
  }, [autoDismiss, bundle]);

  return (
    <DemoFrame
      title="A small Redux store you can poke"
      instructions="Add toasts and watch the action log. Ticks change only TickView. Adding an info toast changes ToastList, but ErrorCount keeps the same number so it does not re-render."
    >
      <Provider store={bundle.store}>
        <Toolbar label="Dispatch actions">
          <Button
            size="sm"
            onClick={() => {
              bundle.store.dispatch(addToast(`Saved #${counter}`, 'info'));
              setCounter((c) => c + 1);
            }}
          >
            Add info toast
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              bundle.store.dispatch(addToast(`Failed #${counter}`, 'error'));
              setCounter((c) => c + 1);
            }}
          >
            Add error toast
          </Button>
          <Button size="sm" variant="secondary" onClick={() => bundle.store.dispatch(tick())}>
            Tick (unrelated)
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => append(`selector computed ${selectorBundle.stats.computes} time(s) so far`)}
          >
            Read selector compute count
          </Button>
          <span className="inline-flex items-center gap-2">
            <Switch id="redux-auto-dismiss" checked={autoDismiss} onCheckedChange={setAutoDismiss} />
            <Label htmlFor="redux-auto-dismiss">Listener: auto-dismiss after 3 s</Label>
          </span>
        </Toolbar>
        <div className="grid gap-2 md:grid-cols-3">
          <ToastList />
          <ErrorCount selector={selectorBundle.selector} />
          <TickView />
        </div>
        <StatePanel />
      </Provider>
      <LogView
        label="Action log (from the logging middleware)"
        lines={log}
        empty="Dispatch an action to see it here."
      />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Redux Toolkit</strong> (RTK) keeps one store of plain data. Components read it with selectors and change
        it by dispatching actions. A reducer is a pure function: given the old state and an action, it returns the new
        state. Atlas uses Redux only for global client state: session, permissions, feature flags, preferences and
        toasts.
      </p>
      <h3>The parts</h3>
      <ul>
        <li>
          <code>createSlice</code>: reducers and actions together. Immer lets you write <code>push</code> and still get
          immutable updates.
        </li>
        <li>
          <code>prepare</code>: makes impure values (ids, time) before the reducer, so reducers stay pure.
        </li>
        <li>
          <strong>Middleware</strong>: code that sees every action. A logger is the simplest one.
        </li>
        <li>
          <strong>Listener middleware</strong>: runs a side effect after a matching action. Atlas saves preferences to
          storage and shows error toasts this way (<code>listeners.ts</code>).
        </li>
        <li>
          <code>createSelector</code>: a memoized selector. It recomputes only when its inputs change by reference.
        </li>
        <li>
          <strong>Typed hooks</strong>: <code>useAppSelector</code> and <code>useAppDispatch</code> are made with{' '}
          <code>withTypes</code>, so no component repeats generics.
        </li>
      </ul>
      <Compare
        beforeNote="A selector that returns a new array every time. Redux sees a new reference, so the component re-renders after every action."
        before={`// returns a NEW array each call
const errors = useAppSelector((s) =>
  s.notifications.toasts.filter((t) => t.tone === 'error'),
);`}
        afterNote="Select a primitive, or memoize with createSelector. The component re-renders only when the answer changes."
        after={`const selectErrorCount = createSelector(
  [(s: RootState) => s.notifications.toasts],
  (toasts) => toasts.filter((t) => t.tone === 'error').length,
);
const errors = useAppSelector(selectErrorCount);`}
      />
      <p>
        <strong>PITFALL:</strong> do not put side effects (storage, network, timers) in a reducer. Do not store values
        you can compute; compute them in a selector.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'state/redux-toolkit',
  track: 'state',
  title: 'Redux Toolkit',
  summary: 'Slices, middleware, listeners and memoized selectors, for state that is global and changes rarely.',
  sayIt:
    'Reducers stay pure, side effects go in middleware or listeners, and components select the smallest value they need.',
  order: 20,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'apps/portal/src/app/store/store.ts', note: 'configureStore and the middleware order.' },
    { path: 'apps/portal/src/app/store/notifications-slice.ts', note: 'A slice with a prepare callback.' },
    { path: 'apps/portal/src/app/store/flags-slice.ts', note: 'Feature flags and a selector.' },
    { path: 'apps/portal/src/app/store/listeners.ts', note: 'Listener middleware: storage and error toasts.' },
    { path: 'apps/portal/src/app/store/hooks.ts', note: 'Typed hooks with withTypes and small selectors.' },
  ],
  questions: [
    {
      q: 'Why does Atlas use Redux Toolkit and not only Zustand?',
      a: 'Redux holds global client state: session, permissions, flags and toasts. These are read in many places and change rarely. Redux gives one action log, good devtools and clear rules, which help when many features use the same state. Zustand is lighter, so we use it for feature state that changes often, like canvas nodes. Each tool has one clear job.',
      pocket: 'Redux for global, slow-changing state; Zustand for fast feature state.',
    },
    {
      q: 'How does a selector stop extra re-renders?',
      a: 'useSelector runs the selector after each action and compares the result with the last one by reference. If the result is the same, the component does not re-render. So I select the smallest value, like a boolean. If I must compute something, I use createSelector so it returns the same reference when its inputs did not change.',
      pocket: 'Select small values; memoize computed ones with createSelector.',
    },
    {
      q: 'Where do side effects go in Redux?',
      a: 'Never in reducers, because reducers must be pure. Simple async work goes in thunks. Effects that react to actions, like saving to storage, go in listener middleware. Atlas uses a listener to save preferences and to show an error toast when a thunk fails. This keeps components free of repeated effect code.',
      pocket: 'Reducers pure; thunks for async; listeners for reactions.',
    },
    {
      q: 'What does the prepare callback do in createSlice?',
      a: 'It builds the action payload before the reducer runs. I use it for impure values such as random ids or timestamps. The reducer then stays pure and easy to test. In Atlas, addToast uses prepare to create the toast id with nanoid.',
      pocket: 'prepare makes ids and times, so reducers stay pure.',
    },
  ],
});

/**
 * WHAT   Lesson: debounce, throttle and cancellation for a search box.
 * WHY    A search box fires on every key. Without control it sends too many requests, and a slow
 *        old answer can arrive after a newer one and replace it with stale data.
 * TOPIC  Debounce; throttle; `AbortController`; race conditions (stale responses).
 * HOW    The lab counts raw keystrokes, debounced calls and throttled calls side by side. A
 *        simulated slow search can run with or without cancellation. With "abort", each new
 *        request aborts the previous one, so only the newest answer can arrive.
 * TRADE-OFF  Debounce adds a delay before the first request; throttle may show slightly old
 *        results. Cancellation adds code in every request path, but it is the only fix that
 *        also saves the work.
 * SAY IT "Debounce limits how often I ask, abort makes sure only the latest answer counts."
 * SEE    apps/portal/src/shared/api/http-client.ts, apps/portal/src/shared/hooks/useDebouncedValue.ts,
 *        apps/portal/src/shared/hooks/useDebouncedCallback.ts, learn/state/server-vs-client-state
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Input, Label, Select } from '@atlas/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

// ---- Small typed helpers (the lesson teaches these) ---------------------------------------

/** A function that can also be cancelled. */
interface Cancelable<A extends readonly unknown[]> {
  (...args: A): void;
  cancel: () => void;
}

/**
 * Debounce: wait until calls stop for `waitMs`, then run once with the last arguments.
 * @example const save = debounce((text: string) => api.save(text), 300);
 * WHY: a burst of keys becomes one call, after the user pauses.
 */
function debounce<A extends readonly unknown[]>(fn: (...args: A) => void, waitMs: number): Cancelable<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const debounced = (...args: A) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      fn(...args);
    }, waitMs);
  };
  debounced.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  return debounced;
}

/**
 * Throttle: run at most once every `waitMs`. The first call runs at once; the last call in a burst runs at the end.
 * @example const onScroll = throttle(() => measure(), 100);
 * WHY: results keep coming during a long burst, but not faster than the limit.
 */
function throttle<A extends readonly unknown[]>(fn: (...args: A) => void, waitMs: number): Cancelable<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastRun = Number.NEGATIVE_INFINITY;
  let pending: A | undefined;
  const throttled = (...args: A) => {
    const remaining = waitMs - (performance.now() - lastRun);
    if (remaining <= 0) {
      clearTimeout(timer);
      timer = undefined;
      pending = undefined;
      lastRun = performance.now();
      fn(...args);
      return;
    }
    // Inside the quiet window: remember the latest arguments and run once when the window ends.
    pending = args;
    timer ??= setTimeout(() => {
      timer = undefined;
      lastRun = performance.now();
      const latest = pending;
      pending = undefined;
      if (latest) fn(...latest);
    }, remaining);
  };
  throttled.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    pending = undefined;
  };
  return throttled;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

// ---- A simulated slow search ---------------------------------------------------------------

const NAMES = [
  'Amira Hassan',
  'Amir Khalil',
  'Bruno Silva',
  'Chen Wei',
  'Dalia Nasser',
  'Farah Aziz',
  'Hana Sato',
  'Noor Haddad',
] as const;

interface SearchAnswer {
  readonly query: string;
  readonly hits: readonly string[];
}

/**
 * Simulated search. The delay depends on the query length, so a short old query can finish AFTER a longer new one.
 * That is the race we want to show. The `signal` cancels the wait, like `fetch` does.
 */
function simulatedSearch(query: string, signal: AbortSignal): Promise<SearchAnswer> {
  const delay = 250 + ((query.length * 7919) % 5) * 300;
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      const needle = query.toLowerCase();
      resolve({ query, hits: NAMES.filter((n) => n.toLowerCase().includes(needle)) });
    }, delay);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

// ---- The lab: all logic outside React, read with useSyncExternalStore ----------------------

type Strategy = 'raw' | 'debounce' | 'throttle';
type Protection = 'none' | 'abort';

const WAIT_MS = 400;

interface LabState {
  readonly strategy: Strategy;
  readonly protection: Protection;
  readonly keystrokes: number;
  readonly debounced: number;
  readonly throttled: number;
  readonly started: number;
  readonly aborted: number;
  readonly finished: number;
  readonly staleShown: number;
  readonly shownFor: string | null;
  readonly shownHits: readonly string[];
  readonly log: readonly string[];
}

const INITIAL: LabState = {
  strategy: 'debounce',
  protection: 'abort',
  keystrokes: 0,
  debounced: 0,
  throttled: 0,
  started: 0,
  aborted: 0,
  finished: 0,
  staleShown: 0,
  shownFor: null,
  shownHits: [],
  log: [],
};

interface Lab {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => LabState;
  readonly type: (query: string) => void;
  readonly configure: (patch: { strategy?: Strategy; protection?: Protection }) => void;
  readonly reset: () => void;
  readonly dispose: () => void;
}

function createLab(): Lab {
  let state = INITIAL;
  const listeners = new Set<() => void>();
  const controllers = new Set<AbortController>();
  let activeController: AbortController | null = null;
  let sequence = 0; // number of the newest request that was started

  const update = (next: LabState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const search = (query: string) => {
    // Protection "abort": cancel the request that is still in flight before starting a new one.
    if (state.protection === 'abort') activeController?.abort();
    const controller = new AbortController();
    controllers.add(controller);
    activeController = controller;
    sequence += 1;
    const mySequence = sequence;
    update({ ...state, started: state.started + 1, log: [...state.log, `start #${mySequence} "${query}"`].slice(-12) });
    simulatedSearch(query, controller.signal).then(
      (answer) => {
        controllers.delete(controller);
        // STALE = this answer is for a request that is not the newest one any more.
        const stale = mySequence < sequence;
        update({
          ...state,
          finished: state.finished + 1,
          staleShown: state.staleShown + (stale ? 1 : 0),
          shownFor: answer.query,
          shownHits: answer.hits,
          log: [
            ...state.log,
            `answer #${mySequence} "${answer.query}"${stale ? '  <- STALE, shown anyway' : ''}`,
          ].slice(-12),
        });
      },
      (error: unknown) => {
        controllers.delete(controller);
        if (isAbortError(error)) {
          update({
            ...state,
            aborted: state.aborted + 1,
            log: [...state.log, `abort #${mySequence} "${query}"`].slice(-12),
          });
        }
      },
    );
  };

  const onDebounced = (query: string) => {
    update({ ...state, debounced: state.debounced + 1 });
    if (state.strategy === 'debounce') search(query);
  };
  const onThrottled = (query: string) => {
    update({ ...state, throttled: state.throttled + 1 });
    if (state.strategy === 'throttle') search(query);
  };
  const debouncedType = debounce(onDebounced, WAIT_MS);
  const throttledType = throttle(onThrottled, WAIT_MS);

  const cancelAll = () => {
    debouncedType.cancel();
    throttledType.cancel();
    for (const controller of controllers) controller.abort();
    controllers.clear();
    activeController = null;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    type(query) {
      const trimmed = query.trim();
      update({ ...state, keystrokes: state.keystrokes + 1 });
      if (trimmed === '') {
        // An empty box needs no request. Drop pending work so nothing arrives later.
        cancelAll();
        return;
      }
      if (state.strategy === 'raw') search(trimmed);
      // The debounced and throttled counters always run, so the reader can compare all three.
      debouncedType(trimmed);
      throttledType(trimmed);
    },
    configure(patch) {
      update({ ...state, ...patch });
    },
    reset() {
      cancelAll();
      update(INITIAL);
    },
    dispose: cancelAll,
  };
}

const STRATEGIES: readonly { value: Strategy; label: string }[] = [
  { value: 'raw', label: 'Raw: every key starts a search' },
  { value: 'debounce', label: 'Debounce: search after a pause' },
  { value: 'throttle', label: 'Throttle: at most one per 400 ms' },
];
const PROTECTIONS: readonly { value: Protection; label: string }[] = [
  { value: 'none', label: 'No cancellation' },
  { value: 'abort', label: 'Abort the previous request' },
];

function Demo() {
  // One lab per mounted demo.
  const [lab] = useState(createLab);
  const state = useSyncExternalStore(lab.subscribe, lab.getSnapshot);
  const [text, setText] = useState('');

  // Cancel timers and requests when the demo unmounts. The lab stays usable afterwards (Strict Mode remounts).
  useEffect(() => lab.dispose, [lab]);

  return (
    <DemoFrame
      title="Search box lab (simulated slow search)"
      instructions="Type a few letters quickly, such as 'amir'. Try each strategy, and turn cancellation off to see a stale answer win."
    >
      <div className="grid gap-1">
        <Label htmlFor="search-lab-input">Search made-up customers</Label>
        <Input
          id="search-lab-input"
          type="search"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            lab.type(e.target.value);
          }}
        />
      </div>
      <Toolbar label="Settings">
        <Select<Strategy>
          aria-label="Strategy"
          value={state.strategy}
          options={STRATEGIES}
          onValueChange={(strategy) => lab.configure({ strategy })}
        />
        <Select<Protection>
          aria-label="Cancellation"
          value={state.protection}
          options={PROTECTIONS}
          onValueChange={(protection) => lab.configure({ protection })}
        />
        <button
          type="button"
          className="rounded-md border px-3 py-1.5 text-sm"
          onClick={() => {
            lab.reset();
            setText('');
          }}
        >
          Reset
        </button>
      </Toolbar>
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Raw keystrokes" value={state.keystrokes} />
        <Stat label="Debounced calls" value={state.debounced} />
        <Stat label="Throttled calls" value={state.throttled} />
        <Stat label="Requests started" value={state.started} />
        <Stat label="Requests aborted" value={state.aborted} />
        <Stat label="Requests finished" value={state.finished} />
        <Stat label="Stale answers shown" value={state.staleShown} tone={state.staleShown > 0 ? 'bad' : 'good'} />
      </div>
      <div className="grid gap-1 text-sm" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2">
          <span>Answer on screen is for:</span>
          <Badge tone={state.shownFor === null ? 'neutral' : 'primary'}>{state.shownFor ?? 'nothing yet'}</Badge>
        </div>
        <p className="text-muted-foreground">
          {state.shownHits.length > 0 ? state.shownHits.join(', ') : 'No matches yet.'}
        </p>
      </div>
      <LogView label="Request log (delays are simulated)" lines={state.log} empty="Type in the box." />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A search box has two problems. <strong>Too many calls</strong>: typing &quot;amira&quot; fires five events.{' '}
        <strong>Wrong order</strong>: a slow answer for &quot;am&quot; can arrive after the fast answer for
        &quot;amira&quot;, and the screen shows the wrong results. This is a <em>race condition</em>.
      </p>
      <h3>Three tools</h3>
      <ul>
        <li>
          <strong>Debounce</strong>: wait until the user stops for N ms, then run once. Best for search and autosave:
          only the final value matters.
        </li>
        <li>
          <strong>Throttle</strong>: run at most once every N ms during a burst. Best for scroll, resize and drag: you
          want steady updates, not one at the end.
        </li>
        <li>
          <strong>Cancel</strong>: when a new request starts, abort the old one with an <code>AbortController</code>. It
          saves network and CPU, and a cancelled request can never overwrite newer data.
        </li>
      </ul>
      <CodeBlock
        title="Small typed helpers (the demo uses these exact ones)"
        code={`function debounce<A extends readonly unknown[]>(fn: (...a: A) => void, waitMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const debounced = (...args: A) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}`}
      />
      <Compare
        beforeNote="Every key sends a request, and whichever answer arrives last wins, even if it is old."
        before={`onChange={async (e) => {
  const data = await fetchResults(e.target.value);
  setResults(data); // may be an old answer
}}`}
        afterNote="Debounced, and each new request aborts the previous one. Only the newest can finish."
        after={`const controller = new AbortController();
previous?.abort();
previous = controller;
const data = await http.get(url, schema, { signal: controller.signal });
setResults(data); // an old request rejects (ApiError kind 'aborted'), so it never gets here`}
      />
      <h3>Where Atlas uses it</h3>
      <p>
        <code>http-client.ts</code> accepts an <code>AbortSignal</code> and treats an abort as a cancelled request, not
        as an error to show. TanStack Query passes its own signal to query functions. When the key changes, the old
        query loses its last observer, and because the query function used the signal, TanStack Query aborts it. Each
        key also has its own cache entry, so a late answer for an old key cannot land in the new one.
      </p>
      <ul>
        <li>
          The segment builder debounces the rule tree with <code>useDebouncedValue</code> (400 ms) and puts the
          debounced tree in the query key of its live audience estimate (<code>useAudienceEstimate</code>).
        </li>
        <li>
          The customer search box debounces the <em>event</em> with <code>useDebouncedCallback</code>: the write to the
          URL waits for a pause, and the callback also has <code>flush</code> and <code>cancel</code>.
        </li>
      </ul>
      <p>
        A second guard is a request number: ignore any answer whose number is not the latest. Use it when the API does
        not support cancellation. Remember that aborting stops the <em>waiting</em>; the server may still do the work.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'performance/debounce-throttle-cancel',
  track: 'performance',
  title: 'Debounce, throttle and cancel',
  summary: 'Control how often a search runs, and use AbortController so a slow old answer never replaces a newer one.',
  sayIt: 'Debounce limits how often I ask, and abort makes sure only the latest answer counts.',
  order: 60,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'Passes an AbortSignal to fetch and treats an abort as a cancel.',
    },
    {
      path: 'apps/portal/src/features/segments/hooks/useAudienceEstimate.ts',
      note: 'The debounced live audience estimate: debounced tree in the key, signal passed to fetch.',
    },
    {
      path: 'apps/portal/src/shared/hooks/useDebouncedValue.ts',
      note: 'Debounce a value: the effect cleanup clears the old timer.',
    },
    {
      path: 'apps/portal/src/shared/hooks/useDebouncedCallback.ts',
      note: 'Debounce an event, with stable run, flush and cancel functions.',
    },
  ],
  questions: [
    {
      q: 'What is the difference between debounce and throttle?',
      a: 'Debounce waits until calls stop for a set time, then runs once with the last value. Throttle runs at most once in each time window, even while calls keep coming. I debounce search and autosave, because only the final value matters. I throttle scroll, resize and pointer move, because I want steady updates during the action.',
      pocket: 'Debounce: once after the pause. Throttle: at most once per window.',
    },
    {
      q: 'Debounce alone is not enough for search. Why?',
      a: 'Even with a debounce, two requests can be in flight at once, and the older one can finish last. Then the screen shows results for an old query. I fix it by aborting the previous request with an AbortController, or by ignoring any answer that is not the latest request. With TanStack Query each key has its own cache entry, so an old answer cannot replace the new one, and it aborts the old request if my query function passes the signal on.',
      pocket: 'Requests can still overlap; abort the old one or ignore stale answers.',
    },
    {
      q: 'How does AbortController work with fetch?',
      a: 'I create an AbortController and pass its signal to fetch. When I call abort, the fetch promise rejects with an AbortError. I catch that error and treat it as a normal cancel, not as a failure. In React I abort in the effect cleanup, so changing the input or leaving the page cancels the request.',
      pocket: 'Pass controller.signal to fetch; abort() rejects it with AbortError.',
    },
    {
      q: 'How do you debounce correctly in a React component?',
      a: 'The debounced function must keep the same identity between renders, or each render creates a new timer and nothing is debounced. I create it once, in a ref, useMemo or outside React, and I cancel it on unmount. Often it is simpler to debounce the value, not the function: keep the raw text in state and derive a debounced copy with a timer in an effect. TanStack Query then uses the debounced value in its key. Atlas has both: useDebouncedValue and useDebouncedCallback.',
      pocket: 'Keep one stable debounced function, or debounce the value; cancel on unmount.',
    },
  ],
});

/**
 * WHAT   The dashboard's runtime objects (live store + performance meter) and the React
 *        context that hands them to every widget.
 * WHY    Widgets deep in the tree need the same store instance. A module singleton would leak
 *        state between tests and visits; context gives one instance per mounted dashboard.
 * TOPIC  Provider pattern; dependency injection; "create once" with a `useState` initializer.
 * HOW    The route calls `useState(() => createLiveRuntime())` once and renders
 *        `<LiveRuntimeContext value={runtime}>` (React 19 renders a context directly as a provider).
 *        Widgets call `useLiveRuntime()`. The context value never changes, so the provider
 *        never re-renders consumers by itself; widgets re-render only through store selectors.
 * TRADE-OFF  A context that carries a store (not the values) is the standard way to scope a
 *        Zustand store. Putting the values in context instead would re-render every consumer
 *        on each update.
 * SAY IT "Put the store in context, not the state; consumers subscribe to the slices they need."
 * SEE    apps/portal/src/features/live-dashboard/store.ts, learn/patterns/provider-di
 */
import { createContext, use } from 'react';
import { createPerfMeter, type PerfMeter } from '@/shared/perf/perf-meter.ts';
import { createLiveStore, type LiveStore } from './store.ts';

export interface LiveRuntime {
  readonly store: LiveStore;
  readonly meter: PerfMeter;
}

/** Creates the store and meter for one dashboard. @example const [runtime] = useState(createLiveRuntime); */
export function createLiveRuntime(): LiveRuntime {
  return { store: createLiveStore(), meter: createPerfMeter() };
}

/** The context; use `useLiveRuntime()` to read it. */
export const LiveRuntimeContext = createContext<LiveRuntime | null>(null);

/**
 * The current dashboard's store and meter.
 * @example const { store } = useLiveRuntime();
 */
export function useLiveRuntime(): LiveRuntime {
  const runtime = use(LiveRuntimeContext);
  if (!runtime) throw new Error('useLiveRuntime must be used inside <LiveRuntimeContext>');
  return runtime;
}

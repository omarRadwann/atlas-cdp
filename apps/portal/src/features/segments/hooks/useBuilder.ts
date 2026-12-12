/**
 * WHAT   React glue for the builder store: the context that carries one store, and selector hooks.
 * WHY    The editor and the wizard each own a store instance. Components below them must read
 *        THAT instance, not a global one, so the store travels by context.
 * TOPIC  Zustand with React context ("store per instance"); selectors; React 19 `use`.
 * HOW    `BuilderContext` holds the store object (it never changes, so the context never
 *        triggers renders). `useBuilder(selector)` subscribes to the slice the component needs;
 *        it re-renders only when that slice changes (compared with Object.is).
 *        `useBuilderActions()` returns the stable actions object.
 * TRADE-OFF  Selectors must return stable values: returning a new object or array every time
 *        makes the component re-render on every store change (use `useShallow` for that).
 * SAY IT "Context carries the store, selectors pick the slice: context for identity, the store for updates."
 * SEE    apps/portal/src/features/segments/store.ts, learn/state/zustand
 */
import { createContext, use } from 'react';
import { useStore } from 'zustand';
import type { BuilderActions, BuilderState, BuilderStore } from '../store.ts';

/** Carries one builder store. Render as `<BuilderContext value={store}>`. */
export const BuilderContext = createContext<BuilderStore | null>(null);

/**
 * The builder store of the nearest provider (for imperative reads in event handlers).
 * @example const store = useBuilderStore(); store.getState().root
 */
export function useBuilderStore(): BuilderStore {
  const store = use(BuilderContext);
  if (!store) throw new Error('Segment builder hooks must be used inside <BuilderContext value={store}>');
  return store;
}

/**
 * Subscribes to a slice of the builder state.
 * @example const canUndo = useBuilder((s) => s.canUndo);
 */
export function useBuilder<T>(selector: (state: BuilderState) => T): T {
  return useStore(useBuilderStore(), selector);
}

/**
 * The builder's actions. WHY a separate hook: the object never changes, so callers never re-render.
 * @example const { addCondition } = useBuilderActions();
 */
export function useBuilderActions(): BuilderActions {
  return useBuilder((state) => state.actions);
}

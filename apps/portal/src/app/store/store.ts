/**
 * WHAT   The Redux store factory and its types (`RootState`, `AppDispatch`).
 * WHY    Global client state: session, flags, notifications and preferences.
 * TOPIC  Redux Toolkit: configureStore, combineSlices, typed state, middleware, DI via thunk extra.
 * HOW    `makeStore({ http, preloadedState })` builds a new store. A factory (not a module
 *        singleton) lets each test get a fresh store with its own fake client.
 *        `RootState` is inferred from the reducer, so adding a slice updates the type.
 * TRADE-OFF  Redux adds boilerplate compared with Context, but gives devtools, middleware and
 *        selectors that avoid re-rendering the whole tree.
 * SAY IT "The store is created by a factory, so the app and every test get their own instance."
 * SEE    apps/portal/src/app/store/hooks.ts, learn/state/redux-toolkit
 */
import { combineSlices, configureStore } from '@reduxjs/toolkit';
import { flagsSlice } from './flags-slice.ts';
import { listenerMiddleware } from './listeners.ts';
import { notificationsSlice } from './notifications-slice.ts';
import { preferencesSlice } from './preferences-slice.ts';
import { sessionSlice } from './session-slice.ts';
import type { ThunkExtra } from './thunk.ts';

export const rootReducer = combineSlices(sessionSlice, flagsSlice, notificationsSlice, preferencesSlice);
export type RootState = ReturnType<typeof rootReducer>;

/**
 * Creates a store with injected dependencies.
 * @example
 * const store = makeStore({ extra: { http }, preloadedState: { preferences: loadPreferences(localStorage) } });
 */
export function makeStore({ extra, preloadedState }: { extra: ThunkExtra; preloadedState?: Partial<RootState> }) {
  return configureStore({
    reducer: rootReducer,
    ...(preloadedState ? { preloadedState } : {}),
    middleware: (getDefault) =>
      // `prepend` so listeners see actions before other middleware changes them.
      getDefault({ thunk: { extraArgument: extra } }).prepend(listenerMiddleware.middleware),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore['dispatch'];

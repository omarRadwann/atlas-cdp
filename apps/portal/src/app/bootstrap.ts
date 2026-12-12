/**
 * WHAT   Composition root: creates the HttpClient, RealtimeClient, store, query client and
 *        i18n instance, and wires them together.
 * WHY    Objects that depend on each other are created in ONE place. Components and tests then
 *        receive them ready-made (dependency injection), instead of importing singletons.
 * TOPIC  Composition root; dependency injection; startup sequence.
 * HOW    The HttpClient reads the token from the store through a closure, created before the
 *        store exists (the closure runs later, at request time).
 *        One RequestLog (Study panel) is created here and injected into both clients as their
 *        observer; the clients never import it.
 *        Saved preferences and the saved token are loaded and validated here.
 *        Tests call `createAppContext` with their own base URL and socket factory.
 * SAY IT "All wiring happens in one composition root; everything else just receives dependencies."
 * SEE    apps/portal/src/main.tsx, apps/portal/src/shared/test/render.tsx
 * TRADE-OFF  A composition root is one more file to read, but no module hides a global instance.
 */
import type { QueryClient } from '@tanstack/react-query';
import type { i18n as I18n } from 'i18next';
import { FetchHttpClient, type HttpClient } from '@/shared/api/http-client.ts';
import { RequestLog } from '@/shared/api/request-log.ts';
import {
  WebSocketRealtimeClient,
  type RealtimeClient,
  type WebSocketRealtimeClientOptions,
} from '@/shared/realtime/realtime-client.ts';
import { createI18n } from './i18n/i18n.ts';
import { createQueryClient } from './query-client.ts';
import { loadPreferences } from './store/preferences-slice.ts';
import { initialSessionState, TOKEN_STORAGE_KEY } from './store/session-slice.ts';
import { makeStore, type AppStore, type RootState } from './store/store.ts';

export interface AppContext {
  store: AppStore;
  http: HttpClient;
  realtime: RealtimeClient;
  queryClient: QueryClient;
  i18n: I18n;
  /** Every API call and socket control message, for the Study panel. */
  requestLog: RequestLog;
}

export interface AppContextOptions {
  apiBaseUrl: string;
  realtime: WebSocketRealtimeClientOptions;
  storage?: Storage | undefined;
  preloadedState?: Partial<RootState>;
  fetchFn?: typeof fetch;
  retry?: boolean;
  /** The current app route (without the base path), stored on each log entry. */
  getPage?: () => string | null;
}

/**
 * Creates every app-wide object.
 * @example
 * const ctx = createAppContext({ apiBaseUrl: '/atlas-cdp/api', realtime: { url } , storage: localStorage });
 */
export function createAppContext(options: AppContextOptions): AppContext {
  let store: AppStore | null = null;
  const requestLog = new RequestLog(options.getPage ? { getPage: options.getPage } : {});
  const http = new FetchHttpClient({
    baseUrl: options.apiBaseUrl,
    getToken: () => store?.getState().session.token ?? null,
    observer: requestLog.httpObserver,
    ...(options.fetchFn ? { fetchFn: options.fetchFn } : {}),
  });
  const preferences = loadPreferences(options.storage);
  const savedToken = options.storage?.getItem(TOKEN_STORAGE_KEY) ?? null;
  store = makeStore({
    extra: { http },
    preloadedState: { preferences, session: initialSessionState(savedToken), ...options.preloadedState },
  });
  return {
    store,
    http,
    realtime: new WebSocketRealtimeClient({ observer: requestLog.realtimeObserver, ...options.realtime }),
    queryClient: createQueryClient(options.retry === undefined ? {} : { retry: options.retry }),
    i18n: createI18n(store.getState().preferences.language),
    requestLog,
  };
}

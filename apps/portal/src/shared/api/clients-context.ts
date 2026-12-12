/**
 * WHAT   React context that carries the `HttpClient` and `RealtimeClient`, and the hooks to read them.
 * WHY    Components should not create clients or import singletons. Passing them by context
 *        lets tests swap in fakes and keeps features unaware of the transport.
 * TOPIC  Provider pattern; dependency injection; React 19 `use(Context)`.
 * HOW    `ClientsProvider` (ClientsProvider.tsx) puts the clients in this context.
 *        `useHttpClient()` and `useRealtimeClient()` read them, and throw a clear error if a
 *        component is rendered outside the provider.
 *        The optional `requestLog` is the Study panel's log of every request; `useRequestLog()`
 *        returns it, or null when the app was built without one.
 * TRADE-OFF  Context lookups are cheap but implicit; the throw makes a missing provider loud.
 * SAY IT "We inject clients through context, so a test changes the network without mocking modules."
 * SEE    apps/portal/src/shared/api/ClientsProvider.tsx, apps/portal/src/shared/test/render.tsx, learn/patterns/provider-di
 */
import { createContext, use } from 'react';
import type { RealtimeClient } from '../realtime/realtime-client.ts';
import type { HttpClient } from './http-client.ts';
import type { RequestLog } from './request-log.ts';

export interface Clients {
  http: HttpClient;
  realtime: RealtimeClient;
  /** The log the clients report to (Study panel). Optional: tests may leave it out. */
  requestLog?: RequestLog | undefined;
}

/** The context object; use the hooks below instead of reading it directly. @example use(ClientsContext) */
export const ClientsContext = createContext<Clients | null>(null);

function useClients(): Clients {
  const clients = use(ClientsContext);
  if (!clients) throw new Error('useHttpClient/useRealtimeClient must be used inside <ClientsProvider>');
  return clients;
}

/** The app's HttpClient. @example const http = useHttpClient(); */
export function useHttpClient(): HttpClient {
  return useClients().http;
}

/** The app's RealtimeClient. @example const realtime = useRealtimeClient(); */
export function useRealtimeClient(): RealtimeClient {
  return useClients().realtime;
}

/** The request log, or null when none was provided. @example const log = useRequestLog(); */
export function useRequestLog(): RequestLog | null {
  return useClients().requestLog ?? null;
}

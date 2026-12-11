/**
 * WHAT   `ClientsProvider`: puts the HttpClient and RealtimeClient into React context.
 * TOPIC  Provider pattern; dependency injection.
 * HOW    Kept in its own file so this file exports only a component (fast refresh rule).
 * SEE    apps/portal/src/shared/api/clients-context.ts
 * WHY    Components read clients from context; this provider is the single place that puts them there.
 * TRADE-OFF  A context provider is implicit wiring; passing clients as props would be explicit but very noisy.
 * SAY IT "Provide dependencies once at the top; read them with a hook anywhere below."
 */
import type { ReactNode } from 'react';
import { ClientsContext, type Clients } from './clients-context.ts';

/**
 * Provides the clients to every component below it.
 * @example
 * <ClientsProvider clients={{ http, realtime }}><App /></ClientsProvider>
 */
export function ClientsProvider({ clients, children }: { clients: Clients; children: ReactNode }) {
  return <ClientsContext value={clients}>{children}</ClientsContext>;
}

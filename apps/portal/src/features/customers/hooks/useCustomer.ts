/**
 * WHAT   `useCustomer(id)`: reads one customer with `useSuspenseQuery`.
 * WHY    Several Customer 360 panels need the same customer. Each calls this hook; TanStack
 *        Query de-duplicates them into ONE request and one cache entry.
 * TOPIC  Suspense data fetching; request de-duplication; shared query options.
 * HOW    `useSuspenseQuery` suspends (throws a promise) until data exists, so `data` is never
 *        undefined in the component. Errors are thrown to the nearest error boundary.
 * TRADE-OFF  Suspense moves loading and error UI out of the component into boundaries. That is
 *        cleaner, but the boundaries must exist, or one panel suspends the whole route.
 * SAY IT "Three panels, one hook, one request: the cache is keyed, not the component."
 * SEE    apps/portal/src/features/customers/components/customer360/PanelBoundary.tsx
 */
import type { Customer } from '@atlas/domain';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerDetailQuery } from '../api.ts';

/**
 * The customer, always defined (suspends until loaded).
 * @example const customer = useCustomer('cus_000042');
 */
export function useCustomer(customerId: string): Customer {
  const http = useHttpClient();
  return useSuspenseQuery(customerDetailQuery(http, customerId)).data;
}

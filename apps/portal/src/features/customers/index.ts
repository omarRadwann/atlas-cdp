/**
 * WHAT   Public surface of the Customers feature: its manifest (nav entry + lazy routes).
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 *        Other features may import only this file from here.
 * TOPIC  Feature manifest (open/closed principle); lazy routes and code splitting.
 * HOW    Two nested routes under `customers`:
 *          /customers               the list (paged or infinite, from `?view=`)
 *          /customers/:customerId   Customer 360
 *        Each route module is `lazy`, so its code is a separate chunk that loads on first visit.
 * TRADE-OFF  Routes defined as data are less visual than JSX `<Route>`s, but they support `lazy`
 *        and let the shell mount every feature without knowing it.
 * SAY IT "A feature plugs in by exporting a manifest; the shell never changes."
 * SEE    apps/portal/src/shared/feature/manifest.ts, apps/portal/src/features/customers/README.md
 */
import { Users } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'customers',
  titleKey: 'customers:title',
  descriptionKey: 'customers:description',
  icon: Users,
  path: '/customers',
  requiredPermission: 'customers:read',
  navOrder: 10,
  routes: [
    {
      path: 'customers',
      children: [
        { index: true, lazy: () => import('./routes/CustomerListRoute.tsx') },
        { path: ':customerId', lazy: () => import('./routes/Customer360Route.tsx') },
      ],
    },
  ],
});

/** Builds the Customer 360 path for a customer id (for cross-links from other features). @example customerPath('cus_000042') */
export function customerPath(customerId: string): string {
  return `/customers/${encodeURIComponent(customerId)}`;
}

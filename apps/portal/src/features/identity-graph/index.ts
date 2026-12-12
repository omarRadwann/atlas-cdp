/**
 * WHAT   Public surface of the Identity graph feature: its manifest (nav entry + lazy routes).
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 *        Other features may import only this file from here.
 * TOPIC  Feature manifest (open/closed principle); nested lazy routes and code splitting.
 * HOW    One layout route with three children:
 *          /identity               pick a customer
 *          /identity/sample        the large sample graph (canvas + Web Worker)
 *          /identity/:customerId   one person's neighbourhood, with merge and split
 *        `sample` is listed before `:customerId` only for reading order: React Router ranks
 *        static segments above dynamic ones anyway.
 * TRADE-OFF  Routes as data are less visual than JSX `<Route>`s, but they support `lazy`, so
 *        React Flow, d3-force and dagre load only when someone opens this feature.
 * SAY IT "The graph libraries are heavy, so the whole feature is a lazy chunk behind its manifest."
 * SEE    apps/portal/src/shared/feature/manifest.ts, ./README.md
 */
import { Network } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'identity-graph',
  titleKey: 'identity-graph:title',
  descriptionKey: 'identity-graph:description',
  icon: Network,
  path: '/identity',
  requiredPermission: 'identity:read',
  navOrder: 20,
  routes: [
    {
      path: 'identity',
      lazy: () => import('./routes/IdentityLayout.tsx'),
      children: [
        { index: true, lazy: () => import('./routes/IdentityIndexRoute.tsx') },
        { path: 'sample', lazy: () => import('./routes/SampleRoute.tsx') },
        { path: ':customerId', lazy: () => import('./routes/NeighbourhoodRoute.tsx') },
      ],
    },
  ],
});

/**
 * Builds the identity graph path for a customer id (for cross-links from other features).
 * @example identityPath('cus_000042') // '/identity/cus_000042'
 */
export function identityPath(customerId: string): string {
  return `/identity/${encodeURIComponent(customerId)}`;
}

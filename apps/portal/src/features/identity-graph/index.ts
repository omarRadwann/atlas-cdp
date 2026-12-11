/**
 * WHAT   Public surface of the Identity graph feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: Graph data, force layout, canvas vs DOM rendering.
 * HOW    `routes` use React Router's `lazy`, so this feature's code is a separate chunk that
 *        loads on first visit. Stage 1 ships a placeholder page; Stage 2 replaces it.
 * SEE    apps/portal/src/shared/feature/manifest.ts, docs/FOUNDATION-GUIDE.md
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
  routes: [{ path: 'identity/*', lazy: () => import('./pages/IdentityGraphPage.tsx') }],
});

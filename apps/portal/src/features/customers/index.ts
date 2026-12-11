/**
 * WHAT   Public surface of the Customers feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: Server state, pagination vs virtualisation, URL state.
 * HOW    `routes` use React Router's `lazy`, so this feature's code is a separate chunk that
 *        loads on first visit. Stage 1 ships a placeholder page; Stage 2 replaces it.
 * SEE    apps/portal/src/shared/feature/manifest.ts, docs/FOUNDATION-GUIDE.md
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
  routes: [{ path: 'customers/*', lazy: () => import('./pages/CustomersPage.tsx') }],
});

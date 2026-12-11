/**
 * WHAT   Public surface of the Live dashboard feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: WebSocket, batching, canvas charts, sliding windows.
 * HOW    `routes` use React Router's `lazy`, so this feature's code is a separate chunk that
 *        loads on first visit. Stage 1 ships a placeholder page; Stage 2 replaces it.
 * SEE    apps/portal/src/shared/feature/manifest.ts, docs/FOUNDATION-GUIDE.md
 */
import { Activity } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'live-dashboard',
  titleKey: 'live-dashboard:title',
  descriptionKey: 'live-dashboard:description',
  icon: Activity,
  path: '/live',
  requiredPermission: 'dashboard:read',
  navOrder: 50,
  routes: [{ path: 'live/*', lazy: () => import('./pages/LiveDashboardPage.tsx') }],
});

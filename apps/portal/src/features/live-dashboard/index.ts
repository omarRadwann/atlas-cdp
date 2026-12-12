/**
 * WHAT   Public surface of the Live dashboard feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: WebSocket,
 *        batching, canvas charts, sliding windows.
 * HOW    `routes` use React Router's `lazy`, so this feature's code, and ECharts with it, is a
 *        separate chunk that loads on first visit to `/live`. Nothing else is exported:
 *        other features must not reach into the dashboard's store or components.
 * TRADE-OFF  A tiny public surface means other features cannot reuse the live store; if one
 *        ever needs it, we promote the pieces to `shared` on purpose.
 * SAY IT "A feature exports a manifest and nothing else; the route module is loaded on demand."
 * SEE    apps/portal/src/shared/feature/manifest.ts, apps/portal/src/features/live-dashboard/README.md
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
  routes: [{ path: 'live', lazy: () => import('./routes/LiveDashboardRoute.tsx') }],
});

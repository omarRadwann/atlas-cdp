/**
 * WHAT   Public surface of the Segments feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: Recursive UI, discriminated unions, complex forms.
 * HOW    `routes` use React Router's `lazy`, so this feature's code is a separate chunk that
 *        loads on first visit. Stage 1 ships a placeholder page; Stage 2 replaces it.
 * SEE    apps/portal/src/shared/feature/manifest.ts, docs/FOUNDATION-GUIDE.md
 */
import { Funnel } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'segments',
  titleKey: 'segments:title',
  descriptionKey: 'segments:description',
  icon: Funnel,
  path: '/segments',
  requiredPermission: 'segments:read',
  navOrder: 30,
  routes: [{ path: 'segments/*', lazy: () => import('./pages/SegmentsPage.tsx') }],
});

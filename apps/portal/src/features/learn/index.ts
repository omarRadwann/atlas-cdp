/**
 * WHAT   Public surface of the Learn feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: React internals, advanced TypeScript, SOLID, patterns.
 * HOW    `routes` use React Router's `lazy`, so this feature's code is a separate chunk that
 *        loads on first visit. Stage 1 ships a placeholder page; Stage 2 replaces it.
 * SEE    apps/portal/src/shared/feature/manifest.ts, docs/FOUNDATION-GUIDE.md
 */
import { GraduationCap } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'learn',
  titleKey: 'learn:title',
  descriptionKey: 'learn:description',
  icon: GraduationCap,
  path: '/learn',
  requiredPermission: 'learn:read',
  navOrder: 70,
  routes: [{ path: 'learn/*', lazy: () => import('./pages/LearnPage.tsx') }],
});

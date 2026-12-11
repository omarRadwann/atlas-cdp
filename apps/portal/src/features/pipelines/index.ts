/**
 * WHAT   Public surface of the Pipelines feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: React Flow, custom nodes, validation, undo/redo.
 * HOW    `routes` use React Router's `lazy`, so this feature's code is a separate chunk that
 *        loads on first visit. Stage 1 ships a placeholder page; Stage 2 replaces it.
 * SEE    apps/portal/src/shared/feature/manifest.ts, docs/FOUNDATION-GUIDE.md
 */
import { Workflow } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'pipelines',
  titleKey: 'pipelines:title',
  descriptionKey: 'pipelines:description',
  icon: Workflow,
  path: '/pipelines',
  requiredPermission: 'pipelines:read',
  navOrder: 40,
  routes: [{ path: 'pipelines/*', lazy: () => import('./pages/PipelinesPage.tsx') }],
});

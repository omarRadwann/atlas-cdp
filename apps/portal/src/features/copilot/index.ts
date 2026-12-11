/**
 * WHAT   Public surface of the Co-pilot feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy routes. Feature topic: Parsing to a typed AST, streaming UI, guarded output.
 * HOW    `routes` use React Router's `lazy`, so this feature's code is a separate chunk that
 *        loads on first visit. Stage 1 ships a placeholder page; Stage 2 replaces it.
 * SEE    apps/portal/src/shared/feature/manifest.ts, docs/FOUNDATION-GUIDE.md
 */
import { Sparkles } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'copilot',
  titleKey: 'copilot:title',
  descriptionKey: 'copilot:description',
  icon: Sparkles,
  path: '/copilot',
  requiredPermission: 'copilot:use',
  flag: 'copilot',
  navOrder: 60,
  routes: [{ path: 'copilot/*', lazy: () => import('./pages/CopilotPage.tsx') }],
});

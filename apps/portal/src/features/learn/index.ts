/**
 * WHAT   Public surface of the Learn feature: its manifest.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 * TOPIC  Feature manifest (open/closed principle); lazy nested routes. Feature topic: React
 *        internals, advanced TypeScript, React Flow, design systems, SOLID, patterns.
 * HOW    learn               layout (track sidebar + Outlet), lazy
 *          index             home: search, progress, all tracks
 *          topics            topics map: job-description line -> screens, files, lessons
 *          :track/:slug      one lesson (the lesson id is "<track>/<slug>")
 *        Every route uses React Router's `lazy`, so Learn is its own chunk.
 * TRADE-OFF  Two URL segments instead of one encoded id keep URLs readable; the price is that
 *        the page rebuilds the id from two params.
 * SAY IT "Lazy nested routes: the layout stays mounted and each page loads on demand."
 * SEE    apps/portal/src/shared/feature/manifest.ts, apps/portal/src/features/learn/README.md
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
  routes: [
    {
      path: 'learn',
      lazy: () => import('./pages/LearnLayout.tsx'),
      children: [
        { index: true, lazy: () => import('./pages/LearnHomePage.tsx') },
        // WHY before :track/:slug: a static segment always wins, but listing it first reads clearly.
        { path: 'topics', lazy: () => import('./pages/TopicsMapPage.tsx') },
        { path: ':track/:slug', lazy: () => import('./pages/LessonPage.tsx') },
      ],
    },
  ],
});

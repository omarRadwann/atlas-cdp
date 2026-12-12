/**
 * WHAT   Public surface of the Segments feature: its manifest (nav entry + lazy routes).
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 *        Other features may import only this file from here.
 * TOPIC  Feature manifest (open/closed principle); nested lazy routes; route guards as layout routes.
 *        Feature topic: recursive UI, discriminated unions, complex forms.
 * HOW    Three nested routes under `segments`:
 *          /segments              the list
 *          /segments/new          the create wizard (needs `segments:write` and the `segment-wizard` flag)
 *          /segments/:segmentId   the builder (read-only for viewers)
 *        Guards are pathless layout routes: they render `<Outlet />` when allowed. Each page module
 *        is `lazy`, so its code is a separate chunk that loads on first visit.
 * TRADE-OFF  This file must stay `.ts` (the registry globs `index.ts`), so the guards use
 *        `createElement` instead of JSX. Slightly noisier, but no second file to keep in sync.
 * SAY IT "Guards wrap routes as layout routes, so a page never has to check access itself."
 * SEE    apps/portal/src/shared/feature/manifest.ts, apps/portal/src/features/segments/README.md
 */
import { createElement } from 'react';
import { Funnel } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';
import { RequireFlag, RequirePermission } from '@/app/guards/guards.tsx';

export const feature = defineFeature({
  id: 'segments',
  titleKey: 'segments:title',
  descriptionKey: 'segments:description',
  icon: Funnel,
  path: '/segments',
  requiredPermission: 'segments:read',
  navOrder: 30,
  routes: [
    {
      path: 'segments',
      children: [
        { index: true, lazy: () => import('./routes/SegmentListRoute.tsx') },
        {
          path: 'new',
          // WHY: two nested guards: first the permission (403 page), then the flag ("switched off" page).
          element: createElement(RequirePermission, { permission: 'segments:write' }),
          children: [
            {
              element: createElement(RequireFlag, { flag: 'segment-wizard' }),
              children: [{ index: true, lazy: () => import('./routes/SegmentWizardRoute.tsx') }],
            },
          ],
        },
        { path: ':segmentId', lazy: () => import('./routes/SegmentEditorRoute.tsx') },
      ],
    },
  ],
});

/** Builds the builder path for a segment id (for cross-links from other features). @example segmentPath('seg_1') */
export function segmentPath(segmentId: string): string {
  return `/segments/${encodeURIComponent(segmentId)}`;
}

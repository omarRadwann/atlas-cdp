/**
 * WHAT   The route tree: sign-in, the signed-in shell, home, status pages and every feature.
 * WHY    One place that shows how URLs map to screens and which guards protect them.
 * TOPIC  React Router data router: lazy routes, layout routes, error boundaries, basename.
 * HOW    / (root: error boundary, scroll restoration)
 *          sign-in                      lazy page
 *          <RequireSession>             layout guard
 *            <AppLayout>                shell with nav and <Outlet/>
 *              index                    home
 *              forbidden                403 page
 *              study                    printable Study guide (lazy)
 *              <FeatureGuard f>         one per manifest: permission + flag
 *                ...f.routes            lazy feature routes
 *              *                        404
 *        `createAppRoutes(features)` is separate from `createBrowserRouter`, so tests can use the
 *        same tree with a memory router.
 * TRADE-OFF  Route objects are less readable than JSX <Route>, but they allow `lazy`, loaders
 *        and a typed, data-driven tree.
 * SAY IT "Routes are data: each feature contributes lazy route objects under shared guards."
 * SEE    apps/portal/src/app/guards/guards.tsx, learn/performance/code-splitting
 */
import { Spinner } from '@atlas/ui';
import { createBrowserRouter, type RouteObject } from 'react-router';
import type { FeatureManifest } from '@/shared/feature/manifest.ts';
import { AppLayout } from '@/shell/AppLayout.tsx';
import { ForbiddenRoute, NotFoundPage } from '@/shell/pages/StatusPages.tsx';
import { RouteErrorBoundary } from './errors/RouteErrorBoundary.tsx';
import { RootLayout } from './RootLayout.tsx';
import { FeatureGuard, RequireSession } from './guards/guards.tsx';

/**
 * Builds the route tree from the feature manifests.
 * @example createMemoryRouter(createAppRoutes(features), { initialEntries: ['/customers'] })
 */
export function createAppRoutes(features: readonly FeatureManifest[]): RouteObject[] {
  return [
    {
      path: '/',
      Component: RootLayout,
      ErrorBoundary: RouteErrorBoundary,
      HydrateFallback: Spinner,
      children: [
        { path: 'sign-in', lazy: () => import('@/shell/pages/SignInPage.tsx') },
        {
          Component: RequireSession,
          children: [
            {
              Component: AppLayout,
              // A nested boundary keeps the shell (nav) visible when a page fails.
              ErrorBoundary: RouteErrorBoundary,
              children: [
                { index: true, lazy: () => import('@/shell/pages/HomePage.tsx') },
                { path: 'forbidden', Component: ForbiddenRoute },
                // The printable Study guide: a shell route for any signed-in role (no nav entry).
                { path: 'study', lazy: () => import('@/study/StudyGuidePage.tsx') },
                ...features.map((feature): RouteObject => ({
                  id: `feature:${feature.id}`,
                  element: <FeatureGuard feature={feature} />,
                  children: feature.routes,
                })),
                { path: '*', Component: NotFoundPage },
              ],
            },
          ],
        },
      ],
    },
  ];
}

/**
 * The browser router for the app, under the Vite base path.
 * @example const router = createAppRouter(features);
 */
export function createAppRouter(features: readonly FeatureManifest[]) {
  // BASE_URL is '/atlas-cdp/'; React Router wants it without the trailing slash.
  return createBrowserRouter(createAppRoutes(features), {
    basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
  });
}

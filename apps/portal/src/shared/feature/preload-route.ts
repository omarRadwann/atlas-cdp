/**
 * WHAT   `preloadRoute(routes, path)` and `useIntentPrefetch(routes, path)`: load a route's lazy
 *        code before the user clicks, when they show intent (hover, focus, touch).
 * WHY    `<Link prefetch="intent">` does NOTHING in data-router mode. In React Router 8 the prop
 *        only works inside framework mode: `usePrefetchBehavior` returns no handlers when there
 *        is no `FrameworkContext` (react-router/dist/development/lib/dom/ssr/components.js).
 *        We use `createBrowserRouter`, so we build intent prefetch ourselves from the manifests.
 * TOPIC  Route-level code splitting; prefetch on intent; React Router `matchRoutes` and `lazy`.
 * HOW    - `matchRoutes` finds every route on the path (layouts, guards, the page).
 *        - Each matched route's `lazy` is called. `lazy` is just `() => import('./Page.tsx')`,
 *          so calling it starts the chunk download. The browser keeps the module, so when the
 *          router calls the same `lazy` on navigation the import resolves at once.
 *        - A WeakSet remembers which `lazy` functions already ran: hovering ten times is one load.
 *        - Errors are ignored here: the real navigation retries and shows the error boundary.
 * TRADE-OFF  Prefetch spends bandwidth on pages the user may not open. Intent (hover or focus)
 *        is a good signal; "render" or "viewport" prefetch would load more and guess more.
 *        We preload code only, not data: route data here comes from TanStack Query in the page.
 * SAY IT "In data-router mode Link's prefetch prop is a no-op, so on hover I call the matched
 *        routes' lazy functions myself; the chunk is in the module cache before the click."
 * SEE    apps/portal/src/shell/pages/HomePage.tsx, apps/portal/src/shared/feature/manifest.ts,
 *        learn/performance/code-splitting
 */
import { useMemo } from 'react';
import { matchRoutes, type RouteObject } from 'react-router';

type LazyLoader = () => Promise<unknown>;

/** `lazy` functions that already started. A WeakSet does not keep old route objects alive. */
const started = new WeakSet<LazyLoader>();

/** A route's `lazy` is a function or an object of per-property functions; collect them all. */
function loadersOf(route: RouteObject): LazyLoader[] {
  const lazy: unknown = route.lazy;
  if (typeof lazy === 'function') return [lazy as LazyLoader];
  if (typeof lazy === 'object' && lazy !== null) {
    return Object.values(lazy).filter((value): value is LazyLoader => typeof value === 'function');
  }
  return [];
}

/**
 * Starts loading the lazy code of every route that matches `path`. Safe to call many times.
 * @example await preloadRoute(feature.routes, '/segments');
 * WHY a promise: tests (and callers who care) can wait for the chunks; the UI does not need to.
 */
export async function preloadRoute(routes: RouteObject[], path: string): Promise<void> {
  const matches = matchRoutes(routes, path) ?? [];
  const loads: Promise<unknown>[] = [];
  for (const match of matches) {
    for (const load of loadersOf(match.route)) {
      if (started.has(load)) continue;
      started.add(load);
      loads.push(
        load().catch(() => {
          // Forget the failure, so a later hover (or the real navigation) can try again.
          started.delete(load);
        }),
      );
    }
  }
  await Promise.all(loads);
}

/**
 * Event handlers that preload a route when the user shows intent to open it.
 * Spread them on a link: hover, keyboard focus and touch all count as intent.
 * @example <Link to={feature.path} {...useIntentPrefetch(feature.routes, feature.path)}>Open</Link>
 * WHY useMemo: the handlers stay the same objects between renders, so the link does not re-render
 * for nothing.
 */
export function useIntentPrefetch(routes: RouteObject[], path: string) {
  return useMemo(() => {
    const prefetch = () => {
      void preloadRoute(routes, path);
    };
    return { onMouseEnter: prefetch, onFocus: prefetch, onTouchStart: prefetch };
  }, [routes, path]);
}

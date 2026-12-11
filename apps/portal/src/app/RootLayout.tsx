/**
 * WHAT   The root route component: renders the matched child route and restores scroll.
 * TOPIC  React Router layout routes; `ScrollRestoration`.
 * HOW    `<ScrollRestoration />` saves the scroll position per history entry, so "Back" returns
 *        the user to where they were on a long list.
 * SEE    apps/portal/src/app/router.tsx
 * WHY    Every page needs scroll restoration; putting it in the root route does it once.
 * TRADE-OFF  Restoring scroll on every navigation can surprise users on pages that should start at the top.
 * SAY IT "Layout routes render shared UI and an Outlet for the matched child."
 */
import { Outlet, ScrollRestoration } from 'react-router';

/** Root layout. @example { path: '/', Component: RootLayout } */
export function RootLayout() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

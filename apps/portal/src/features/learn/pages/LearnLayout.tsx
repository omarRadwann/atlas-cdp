/**
 * WHAT   Layout route for /learn/*: the track sidebar on the start side and the page in an <Outlet/>.
 * WHY    The sidebar stays mounted while the reader moves between lessons, so its scroll
 *        position and open state are kept, and only the lesson area changes.
 * TOPIC  React Router layout routes and nested routes; logical CSS for RTL.
 * HOW    Route tree (index.ts): learn -> [index: home, ':track/:slug': lesson]. This module is
 *        lazy, so the Learn shell loads on first visit; the sidebar needs only the light lesson
 *        index, and each lesson's code loads alone when it is opened (registry.ts).
 * TRADE-OFF  One extra small request per lesson opened, in exchange for a tiny first Learn load.
 * SAY IT "Layout routes keep shared UI mounted while child routes swap in the Outlet."
 * SEE    apps/portal/src/features/learn/index.ts, apps/portal/src/features/learn/components/TrackNav.tsx
 */
import { Outlet } from 'react-router';
import { TrackNav } from '../components/TrackNav.tsx';

/** The Learn layout. @example { path: 'learn', lazy: () => import('./pages/LearnLayout.tsx'), children: [...] } */
export function Component() {
  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      {/* WHY a div, not <aside>: the shell already has an unnamed complementary landmark, and
          two unnamed ones fail axe landmark-unique. The <nav> inside is the landmark here. */}
      <div className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:pe-2">
        <TrackNav />
      </div>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}

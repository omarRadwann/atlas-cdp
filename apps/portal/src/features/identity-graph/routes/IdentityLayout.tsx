/**
 * WHAT   The layout route of the identity graph: page title, the two views (person
 *        neighbourhood, large sample) and an <Outlet /> for the active one.
 * WHY    Both views share a heading and navigation; nested routes give each view its own
 *        URL (deep links, back button) and its own lazy chunk.
 * TOPIC  React Router: layout routes, nested lazy routes, `useMatch` for an "active" link;
 *        feature flags in the UI (the sample tab hides when `identity-canvas` is off).
 * HOW    `/identity` (pick a customer), `/identity/:customerId` (neighbourhood) and
 *        `/identity/sample` (5,000 nodes) all render inside this layout.
 * TRADE-OFF  Tabs as links (not a Tabs widget) because each view is a page with its own URL.
 * SAY IT "A layout route shares the frame; child routes are lazy pages with their own URLs."
 * SEE    apps/portal/src/features/identity-graph/index.ts
 */
import { Badge, cn } from '@atlas/ui';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatch } from 'react-router';
import { useFlag } from '@/app/store/hooks.ts';

const TAB =
  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';
const TAB_ACTIVE = 'bg-muted text-foreground';

/** The identity graph layout. @example { path: 'identity', lazy: () => import('./routes/IdentityLayout.tsx'), children } */
export function Component() {
  const { t } = useTranslation('identity-graph');
  const canvasOn = useFlag('identity-canvas');
  const onSample = useMatch('/identity/sample') !== null;
  return (
    <section aria-labelledby="identity-title" className="grid gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 id="identity-title" className="text-2xl font-semibold">
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="outline">{t('mockNote')}</Badge>
          <nav aria-label={t('views.label')} className="flex gap-1 rounded-lg border p-1">
            <Link
              to="/identity"
              aria-current={onSample ? undefined : 'page'}
              className={cn(TAB, !onSample && TAB_ACTIVE)}
            >
              {t('views.person')}
            </Link>
            {canvasOn ? (
              <Link
                to="/identity/sample"
                aria-current={onSample ? 'page' : undefined}
                className={cn(TAB, onSample && TAB_ACTIVE)}
              >
                {t('views.sample')}
              </Link>
            ) : null}
          </nav>
        </div>
      </header>
      <Outlet />
    </section>
  );
}

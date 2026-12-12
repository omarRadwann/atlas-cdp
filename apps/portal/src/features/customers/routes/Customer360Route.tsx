/**
 * WHAT   Route module for `/customers/:customerId`: the Customer 360 profile. Header, identifiers,
 *        consent, tags, activity charts and the event timeline, each in its own panel.
 * WHY    "360" means one screen with everything we know about one person, from many sources.
 * TOPIC  Suspense boundaries per panel; route params; preserving list state when going back;
 *        prefetch on the list makes this page open with data.
 * HOW    - `customerId` comes from the URL. Every panel gets only the id and reads its own data;
 *          panels that need the customer share one cached query (no prop drilling, one request).
 *        - Each panel is wrapped in `PanelBoundary` (Suspense + error boundary), so the charts
 *          can still load while the timeline fails, and vice versa.
 *        - The breadcrumb "Customers" link restores the list URL (filters, page, mode) that the
 *          list passed in `location.state`. A deep link without state just goes to `/customers`.
 *        - `key={customerId}` on the panels: moving to another customer resets panel state
 *          (e.g. a half-typed tag) instead of carrying it over.
 * TRADE-OFF  Many small requests (detail, activity, events) instead of one big "360" endpoint.
 *        They load in parallel and fail independently; one endpoint would be fewer round trips.
 * SAY IT "Each panel suspends and fails on its own; the shared cache means no prop drilling and no duplicate requests."
 * SEE    apps/portal/src/features/customers/components/customer360/PanelBoundary.tsx
 */
import { Breadcrumbs } from '@atlas/ui';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { z } from 'zod';
import { ActivityCharts } from '../components/customer360/ActivityCharts.tsx';
import { ConsentPanel } from '../components/customer360/ConsentPanel.tsx';
import { EventTimeline } from '../components/customer360/EventTimeline.tsx';
import { IdentifiersPanel } from '../components/customer360/IdentifiersPanel.tsx';
import { PanelBoundary } from '../components/customer360/PanelBoundary.tsx';
import { ProfileHeader } from '../components/customer360/ProfileHeader.tsx';
import { TagsPanel } from '../components/customer360/TagsPanel.tsx';

// WHY a schema: `location.state` is `unknown` (anything could have put it there).
const ListStateSchema = z.object({ listSearch: z.string() });

/**
 * The Customer 360 page.
 * @example { path: ':customerId', lazy: () => import('./routes/Customer360Route.tsx') }
 */
export function Component() {
  const { t } = useTranslation('customers');
  const { customerId = '' } = useParams();
  const location = useLocation();
  const fromList = ListStateSchema.safeParse(location.state);
  const backHref = `/customers${fromList.success ? fromList.data.listSearch : ''}`;

  return (
    <section aria-label={t('profile.pageLabel')} className="grid gap-4">
      <Breadcrumbs
        label={t('profile.breadcrumb')}
        items={[{ label: t('title'), href: backHref }, { label: customerId }]}
        renderLink={(crumb) => (
          <Link to={crumb.href} className="hover:text-foreground hover:underline">
            {crumb.label}
          </Link>
        )}
      />

      <div key={customerId} className="grid gap-4 lg:grid-cols-3">
        <PanelBoundary id="profile" title={t('panels.profile')} className="lg:col-span-3" skeletonRows={2} bare>
          <ProfileHeader customerId={customerId} />
        </PanelBoundary>
        <PanelBoundary id="identifiers" title={t('panels.identifiers')}>
          <IdentifiersPanel customerId={customerId} />
        </PanelBoundary>
        <PanelBoundary id="consent" title={t('panels.consent')}>
          <ConsentPanel customerId={customerId} />
        </PanelBoundary>
        <PanelBoundary id="tags" title={t('panels.tags')}>
          <TagsPanel customerId={customerId} />
        </PanelBoundary>
        <PanelBoundary id="activity" title={t('panels.activity')} className="lg:col-span-2" skeletonRows={4}>
          <ActivityCharts customerId={customerId} />
        </PanelBoundary>
        <PanelBoundary id="timeline" title={t('panels.timeline')} skeletonRows={6}>
          <EventTimeline customerId={customerId} />
        </PanelBoundary>
      </div>
    </section>
  );
}

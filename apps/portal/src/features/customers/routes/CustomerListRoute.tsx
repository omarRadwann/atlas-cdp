/**
 * WHAT   Route module for `/customers`: the page title, the filter bar and one of the two list
 *        modes (paged or infinite), chosen by `?view=` in the URL.
 * WHY    The route is the "composition root" of the page: it reads URL state and hands it to
 *        the parts. The parts do not know about each other.
 * TOPIC  Route vs container vs view (single responsibility); lazy route modules; URL state.
 * HOW    `useCustomerListState()` parses the URL once. The filter bar and the active list mode
 *        receive the same `state` and `update`. `useIsFetching` on the list key prefix drives the
 *        spinner in the search box without the list having to report it.
 *        React Router lazy-loads this module; it exports `Component`.
 * TRADE-OFF  Switching modes unmounts one list and mounts the other, so each mode has its own
 *        cache entry and the switch may show a skeleton once. Sharing one cache entry would need
 *        the same API shape for both, which would hide the comparison we want to show.
 * SAY IT "The route composes; hooks hold the logic; components just render props."
 * SEE    apps/portal/src/features/customers/index.ts, apps/portal/src/features/customers/README.md
 */
import { Badge } from '@atlas/ui';
import { useIsFetching } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useHasPermission } from '@/app/store/hooks.ts';
import { customerKeys } from '../api.ts';
import { CustomerFilters } from '../components/CustomerFilters.tsx';
import { InfiniteCustomerList } from '../components/InfiniteCustomerList.tsx';
import { PagedCustomerList } from '../components/PagedCustomerList.tsx';
import { useCustomerListState } from '../hooks/useCustomerListState.ts';

/**
 * The customer list page.
 * @example { path: 'customers', children: [{ index: true, lazy: () => import('./routes/CustomerListRoute.tsx') }] }
 */
export function Component() {
  const { t } = useTranslation('customers');
  const [state, update] = useCustomerListState();
  const fetching = useIsFetching({ queryKey: customerKeys.lists() }) > 0;
  const canSeePii = useHasPermission('pii:read');

  return (
    // WHY no aria-labelledby: a named <section> becomes a "region" landmark, and the table's own
    // scroll region is already named "Customers". Two landmarks with one name fail axe (landmark-unique).
    <section className="grid gap-4">
      <header className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 id="customers-title" className="text-2xl font-semibold">
            {t('title')}
          </h1>
          {canSeePii ? null : <Badge tone="warning">{t('pii.maskedBadge')}</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">
          {state.view === 'pages' ? t('view.pagesHint') : t('view.infiniteHint')}
        </p>
      </header>

      <CustomerFilters state={state} update={update} fetching={fetching} />

      {state.view === 'pages' ? (
        <PagedCustomerList state={state} update={update} />
      ) : (
        <InfiniteCustomerList state={state} update={update} />
      )}
    </section>
  );
}

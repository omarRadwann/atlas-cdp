/**
 * WHAT   Mode 2 of the customer list: INFINITE SCROLL over a CURSOR API, drawn in a VIRTUALIZED
 *        table. Pages of 100 rows load as you scroll; only the visible rows exist in the DOM.
 * WHY    For browsing (not jumping), endless scrolling feels natural. Cursor paging never needs
 *        a total and never repeats rows, and virtualisation keeps 10,000 loaded rows as cheap
 *        as 30. Together they can reach all 100,000 customers.
 * TOPIC  `useInfiniteQuery` (pages + `getNextPageParam`); TanStack Virtual; scroll-driven
 *        loading with a keyboard alternative; aria-live progress.
 * HOW    - `data.pages` holds every loaded cursor page; we flatten them once with `useMemo`.
 *        - The grid tells us when the user scrolls near the end; we call `fetchNextPage()`
 *          unless a fetch is already running, there is no next page, or the last one failed.
 *        - A "Load more" button does the same for keyboard and screen reader users, who may
 *          never scroll the box.
 *        - A polite live region says "Loaded 300 customers" so progress is not only visual.
 * TRADE-OFF  No page numbers and no total, so you cannot jump to "row 50,000" or share a deep
 *        position. Refetching an infinite query refetches all loaded pages, so we keep it fresh
 *        longer (see api.ts). The paged mode makes the opposite choices.
 * SAY IT "Infinite query for the data, a cursor for the API, a virtualizer for the DOM: each solves a different cost."
 * SEE    apps/portal/src/features/customers/components/PagedCustomerList.tsx, packages/ui/src/data-table/data-table.tsx
 */
import { Button, EmptyState, ErrorState, Spinner } from '@atlas/ui';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerInfiniteQuery } from '../api.ts';
import { filtersOf } from '../hooks/useCustomerListState.ts';
import { describeError } from '../lib/describe-error.ts';
import { formatters } from '../lib/format.ts';
import { CustomerGrid } from './CustomerGrid.tsx';
import type { ListModeProps } from './PagedCustomerList.tsx';
import { TableSkeleton } from './TableSkeleton.tsx';

/**
 * The infinite, virtualized customer list.
 * @example <InfiniteCustomerList state={state} update={update} />
 */
export function InfiniteCustomerList({ state, update }: ListModeProps) {
  const { t, i18n } = useTranslation('customers');
  const http = useHttpClient();
  const filters = useMemo(() => filtersOf(state), [state]);
  // Same idea as the paged list: keep the old rows (dimmed) while a new filter loads.
  const query = useInfiniteQuery({ ...customerInfiniteQuery(http, filters), placeholderData: keepPreviousData });
  const format = formatters(i18n.language);

  // WHY useMemo: flattening thousands of rows on every render (e.g. each scroll-driven render)
  // would be wasted work; it only changes when a page arrives.
  const rows = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);

  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  const loadMore = () => {
    // PITFALL: scroll events fire many times per second; without these guards we would start
    // the same page again and again, or retry a failing page in a tight loop.
    if (!hasNextPage || isFetchingNextPage || isFetchNextPageError) return;
    void fetchNextPage();
  };

  if (query.isPending) return <TableSkeleton label={t('states.loading')} />;

  if (query.isError && query.data === undefined) {
    return (
      <ErrorState
        title={t('states.errorTitle')}
        description={describeError(t, query.error)}
        retryLabel={t('states.retry')}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <p aria-live="polite" className="font-medium">
          {hasNextPage
            ? t('infinite.loaded', { n: format.number(rows.length) })
            : t('infinite.allLoaded', { n: format.number(rows.length) })}
        </p>
        {query.isPlaceholderData ? <span className="text-muted-foreground">{t('states.updating')}</span> : null}
      </div>

      <CustomerGrid
        rows={rows}
        filters={filters}
        stale={query.isPlaceholderData}
        virtual
        onNearEnd={loadMore}
        onSortChange={(sort) => {
          update({ sort });
        }}
        empty={<EmptyState title={t('states.emptyTitle')} description={t('states.emptyBody')} />}
      />

      <div className="flex flex-wrap items-center gap-3">
        {isFetchingNextPage ? <Spinner label={t('infinite.loadingMore')} /> : null}
        {isFetchNextPageError ? (
          <p role="alert" className="text-sm text-danger">
            {t('infinite.pageFailed', { message: describeError(t, query.error) })}
          </p>
        ) : null}
        {hasNextPage ? (
          <Button
            variant="outline"
            size="sm"
            disabled={isFetchingNextPage}
            onClick={() => {
              // An explicit click is allowed to retry a failed page.
              void fetchNextPage();
            }}
          >
            {isFetchNextPageError ? t('states.retry') : t('infinite.loadMore')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

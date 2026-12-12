/**
 * WHAT   Mode 1 of the customer list: SERVER PAGINATION. One page of 25-100 rows from
 *        `GET /api/customers?page&pageSize`, with numbered pages and the page in the URL.
 * WHY    Page numbers are the right tool when people jump around ("page 40"), share a position,
 *        or need a total ("12,431 customers").
 * TOPIC  TanStack Query `placeholderData: keepPreviousData`; prefetching the next page;
 *        loading / empty / error / "stale while refetching" states.
 * HOW    - The query key holds filters + page + page size, all from the URL.
 *        - On a page change the key changes. `keepPreviousData` keeps the old page on screen
 *          (`isPlaceholderData` is true) so we dim it instead of flashing a skeleton.
 *        - After a page arrives we prefetch the next one, so "Next" is usually instant.
 *        - Four states, in order: first load (skeleton), hard error with no data (error block
 *          with retry), refetch error with old data (warning above the old rows), and data.
 * TRADE-OFF  Offset paging needs the server to count every match for the total, and rows can
 *        shift between pages if data changes. The infinite mode avoids both but cannot jump.
 * SAY IT "keepPreviousData turns page changes into 'old page dimmed, new page swaps in' instead of a loading flash."
 * SEE    apps/portal/src/features/customers/components/InfiniteCustomerList.tsx, learn/performance/virtualization
 */
import { CUSTOMER_PAGE_SIZES, type CustomerPageSize } from '@atlas/domain/customers';
import { Button, EmptyState, ErrorState, Pagination, Select, pageCount } from '@atlas/ui';
import { keepPreviousData, noop, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerPageQuery } from '../api.ts';
import { filtersOf, type CustomerListState, type UpdateOptions } from '../hooks/useCustomerListState.ts';
import { describeError } from '../lib/describe-error.ts';
import { formatters } from '../lib/format.ts';
import { CustomerGrid } from './CustomerGrid.tsx';
import { TableSkeleton } from './TableSkeleton.tsx';

export interface ListModeProps {
  state: CustomerListState;
  update: (patch: Partial<CustomerListState>, options?: UpdateOptions) => void;
}

/**
 * The paged customer list.
 * @example <PagedCustomerList state={state} update={update} />
 */
export function PagedCustomerList({ state, update }: ListModeProps) {
  const { t, i18n } = useTranslation('customers');
  const http = useHttpClient();
  const queryClient = useQueryClient();
  // WHY useMemo: `filters` is an effect dependency below; a new object each render would re-run it.
  const filters = useMemo(() => filtersOf(state), [state]);
  const pageQuery = { ...filters, page: state.page, pageSize: state.pageSize };
  // `keepPreviousData` keeps the old page on screen (dimmed) while the next one loads.
  const query = useQuery({ ...customerPageQuery(http, pageQuery), placeholderData: keepPreviousData });
  const format = formatters(i18n.language);

  const total = query.data?.total ?? 0;
  const pages = pageCount(total, state.pageSize);
  const hasNext = query.data !== undefined && !query.isPlaceholderData && state.page < pages;

  // Prefetch the next page once this one is real data (not the placeholder from the last page).
  useEffect(() => {
    if (!hasNext) return;
    // `query()` returns cached data if it is fresh, else fetches; a failed prefetch is ignored.
    void queryClient
      .query(customerPageQuery(http, { ...filters, page: state.page + 1, pageSize: state.pageSize }))
      .catch(noop);
  }, [hasNext, filters, state.page, state.pageSize, http, queryClient]);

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

  const data = query.data;
  const pageSizeOptions = CUSTOMER_PAGE_SIZES.map((size) => ({
    value: String(size),
    label: t('pagination.perPage', { n: format.number(size) }),
  }));
  const outOfRange = data.items.length === 0 && data.total > 0;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <p aria-live="polite" className="font-medium">
          {t('states.total', { n: format.number(data.total) })}
        </p>
        {query.isPlaceholderData ? (
          <span className="text-muted-foreground">{t('states.updating')}</span>
        ) : query.isFetching ? (
          <span className="text-muted-foreground">{t('states.refreshing')}</span>
        ) : null}
      </div>

      {query.isError ? (
        <p role="alert" className="rounded-md border border-warning bg-warning-soft px-3 py-2 text-sm">
          {t('states.staleError', { message: describeError(t, query.error) })}{' '}
          <Button size="sm" variant="link" onClick={() => void query.refetch()}>
            {t('states.retry')}
          </Button>
        </p>
      ) : null}

      <CustomerGrid
        rows={data.items}
        filters={filters}
        stale={query.isPlaceholderData}
        onSortChange={(sort) => {
          update({ sort });
        }}
        empty={
          outOfRange ? (
            <EmptyState
              title={t('states.outOfRangeTitle')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    update({ page: 1 });
                  }}
                >
                  {t('states.firstPage')}
                </Button>
              }
            />
          ) : (
            <EmptyState title={t('states.emptyTitle')} description={t('states.emptyBody')} />
          )
        }
        toolbarExtra={
          <div className="w-36">
            <Select
              aria-label={t('pagination.pageSize')}
              options={pageSizeOptions}
              value={String(state.pageSize)}
              onValueChange={(value) => {
                const size = Number(value);
                const match = CUSTOMER_PAGE_SIZES.find((option): option is CustomerPageSize => option === size);
                if (match) update({ pageSize: match });
              }}
            />
          </div>
        }
      />

      <Pagination
        page={state.page}
        pageSize={state.pageSize}
        total={data.total}
        onPageChange={(page) => {
          update({ page });
        }}
        labels={{
          nav: t('pagination.label'),
          previous: t('pagination.previous'),
          next: t('pagination.next'),
          status: (page, count) => t('pagination.status', { page: format.number(page), pages: format.number(count) }),
        }}
      />
    </div>
  );
}

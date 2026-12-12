/**
 * WHAT   The Customers repository: query keys, query options and write functions for every
 *        customer endpoint.
 * WHY    Components should not know URLs, schemas or cache keys. If they did, the same key would be
 *        typed in five places and one day `invalidateQueries` would miss one.
 * TOPIC  TanStack Query: query key factory, `queryOptions` / `infiniteQueryOptions`,
 *        `keepPreviousData`, request cancel through `signal`; Repository pattern.
 * HOW    - `customerKeys` builds every key from general to specific:
 *            ['customers']
 *            ['customers','list'] -> ['customers','list','paged',{...}] / ['customers','list','infinite',{...}]
 *            ['customers','detail',id] -> [...,'events'] / [...,'activity']
 *          Invalidating a prefix refreshes everything under it.
 *        - Each `...Query(http, args)` returns a typed options object. The same object works for
 *          `useQuery`, `useSuspenseQuery`, `queryClient.query` (prefetch) and `getQueryData`, so types flow.
 *        - Every `queryFn` passes TanStack's `signal` to the HttpClient. When a key changes (the
 *          user typed again) the old query loses its observer and TanStack aborts the request.
 * TRADE-OFF  A factory is a little more code than inline arrays, but keys cannot drift between
 *        the read side and the invalidate side. The `http` client is a parameter (not in the key)
 *        because it is the same object for the whole app.
 * SAY IT "Keys go from general to specific, so I can invalidate one customer or all lists with one prefix."
 * SEE    apps/portal/src/shared/api/query-keys.ts, learn/state/server-vs-client-state
 */
import {
  BulkTagResponseSchema,
  CUSTOMER_CURSOR_LIMIT,
  CustomerActivitySchema,
  CustomerCursorPageSchema,
  CustomerEventPageSchema,
  CustomerFacetsSchema,
  CustomerListPageSchema,
  type BulkTagRequest,
  type CustomerFilters,
  type CustomerPageQuery,
  type CustomerPatch,
} from '@atlas/domain/customers';
import { CustomerSchema, type Customer } from '@atlas/domain';
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { HttpClient, QueryValue } from '@/shared/api/http-client.ts';

/** Page size of the infinite list and the event timeline. */
export const INFINITE_PAGE_SIZE = CUSTOMER_CURSOR_LIMIT.default;
export const EVENTS_PAGE_SIZE = 10;

/**
 * The one place that builds customer query keys.
 * @example
 * queryClient.invalidateQueries({ queryKey: customerKeys.lists() }); // every list, both modes
 * queryClient.setQueryData(customerKeys.detail(id), updated);         // one customer
 */
export const customerKeys = {
  all: ['customers'] as const,
  lists: () => [...customerKeys.all, 'list'] as const,
  paged: (query: CustomerPageQuery) => [...customerKeys.lists(), 'paged', query] as const,
  infinite: (filters: CustomerFilters) => [...customerKeys.lists(), 'infinite', filters] as const,
  facets: () => [...customerKeys.all, 'facets'] as const,
  details: () => [...customerKeys.all, 'detail'] as const,
  detail: (id: string) => [...customerKeys.details(), id] as const,
  events: (id: string) => [...customerKeys.detail(id), 'events'] as const,
  activity: (id: string) => [...customerKeys.detail(id), 'activity'] as const,
};

/**
 * Filters as query-string values. Empty strings are dropped so URLs stay short.
 * @example filtersToQuery({ search: '', city: 'Doha', tier: '', sort: 'id' }) // { city: 'Doha', sort: 'id' }
 */
export function filtersToQuery(filters: CustomerFilters): Record<string, QueryValue> {
  return {
    search: filters.search || undefined,
    city: filters.city || undefined,
    tier: filters.tier || undefined,
    sort: filters.sort,
  };
}

/**
 * One offset page.
 * WHY no placeholderData here: these options are also used to PREFETCH, and a prefetch has no
 * screen to keep old data on. The list adds `placeholderData: keepPreviousData` where it renders.
 * @example const query = useQuery({ ...customerPageQuery(http, { ...filters, page: 2, pageSize: 50 }), placeholderData: keepPreviousData });
 */
export function customerPageQuery(http: HttpClient, query: CustomerPageQuery) {
  return queryOptions({
    queryKey: customerKeys.paged(query),
    queryFn: ({ signal }) =>
      http.get('/customers', CustomerListPageSchema, {
        query: { ...filtersToQuery(query), page: query.page, pageSize: query.pageSize },
        signal,
      }),
  });
}

/**
 * The cursor list for infinite scroll. Each page carries `nextCursor`; null means "the end".
 * @example const query = useInfiniteQuery(customerInfiniteQuery(http, filters));
 */
export function customerInfiniteQuery(http: HttpClient, filters: CustomerFilters) {
  return infiniteQueryOptions({
    queryKey: customerKeys.infinite(filters),
    queryFn: ({ pageParam, signal }) =>
      http.get('/customers', CustomerCursorPageSchema, {
        query: { ...filtersToQuery(filters), limit: INFINITE_PAGE_SIZE, cursor: pageParam },
        signal,
      }),
    // WHY `as`: TanStack infers the page param type from this value; null alone would be type `null`.
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    // PITFALL: refetching an infinite query refetches EVERY loaded page in order. With hundreds
    // of pages that is hundreds of requests, so we keep pages fresh for longer.
    staleTime: 5 * 60_000,
  });
}

/**
 * Cities and tags for the filter menus. They never change during a session.
 * @example const { data } = useQuery(customerFacetsQuery(http));
 */
export function customerFacetsQuery(http: HttpClient) {
  return queryOptions({
    queryKey: customerKeys.facets(),
    queryFn: ({ signal }) => http.get('/customers/facets', CustomerFacetsSchema, { signal }),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/**
 * One customer. Used by Customer 360 (with Suspense) and by hover prefetch on the list.
 * @example const { data } = useSuspenseQuery(customerDetailQuery(http, 'cus_000042'));
 */
export function customerDetailQuery(http: HttpClient, id: string) {
  return queryOptions({
    queryKey: customerKeys.detail(id),
    queryFn: ({ signal }) => http.get(`/customers/${encodeURIComponent(id)}`, CustomerSchema, { signal }),
  });
}

/**
 * The event timeline of one customer, newest first, one cursor page at a time.
 * @example const query = useSuspenseInfiniteQuery(customerEventsQuery(http, id));
 */
export function customerEventsQuery(http: HttpClient, id: string) {
  return infiniteQueryOptions({
    queryKey: customerKeys.events(id),
    queryFn: ({ pageParam, signal }) =>
      http.get(`/customers/${encodeURIComponent(id)}/events`, CustomerEventPageSchema, {
        query: { limit: EVENTS_PAGE_SIZE, cursor: pageParam },
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/**
 * Weekly and per-channel numbers for the small charts.
 * @example const { data } = useSuspenseQuery(customerActivityQuery(http, id));
 */
export function customerActivityQuery(http: HttpClient, id: string) {
  return queryOptions({
    queryKey: customerKeys.activity(id),
    queryFn: ({ signal }) =>
      http.get(`/customers/${encodeURIComponent(id)}/activity`, CustomerActivitySchema, { signal }),
  });
}

/**
 * Saves tags and/or consent. The server merges consent key by key and returns the customer.
 * @example await patchCustomer(http, id, { consent: { sms: true } });
 */
export function patchCustomer(http: HttpClient, id: string, patch: CustomerPatch): Promise<Customer> {
  return http.patch(`/customers/${encodeURIComponent(id)}`, patch, CustomerSchema);
}

/**
 * Adds tags to many customers in ONE request (not one request per row).
 * @example await bulkTagCustomers(http, { ids: ['cus_000001'], tags: ['vip'] });
 */
export function bulkTagCustomers(http: HttpClient, request: BulkTagRequest) {
  return http.post('/customers/bulk-tag', request, BulkTagResponseSchema);
}

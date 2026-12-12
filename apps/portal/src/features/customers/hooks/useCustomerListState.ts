/**
 * WHAT   `useCustomerListState`: the list's search text, filters, sort, page, page size and view
 *        mode, stored in the URL search params.
 * WHY    URL state is shareable (send a link to "gold customers in Doha, page 3"), survives a
 *        refresh, and the back button undoes a filter. `useState` would lose all of that.
 * TOPIC  URL as state; parsing untrusted input with zod; functional updates; history push vs replace.
 * HOW    - `parseCustomerListSearch` reads the params. Each field is parsed on its own with a
 *          fallback, so one bad value (`?page=banana`) does not throw away the good ones.
 *        - `serializeCustomerListState` writes only values that differ from the defaults, so the
 *          plain list has a clean `/customers` URL.
 *        - `update(patch)` merges a patch. Any change to filters, sort, page size or view resets
 *          `page` to 1, because page 7 of the old result means nothing in the new one.
 *        - Typing in search uses `replace` (no history entry per keystroke); paging uses `push`.
 * TRADE-OFF  The URL holds only strings, so every read parses. The parse is cheap and gives us
 *        validation for free. A state library would be faster to write to, but not shareable.
 * SAY IT "Filters live in the URL, parsed with a schema, so links, refresh and back all just work."
 * SEE    apps/portal/src/features/customers/routes/CustomerListRoute.tsx, learn/state/url-state
 */
import {
  CUSTOMER_PAGE_SIZES,
  CustomerFiltersSchema,
  DEFAULT_CUSTOMER_PAGE_SIZE,
  DEFAULT_CUSTOMER_SORT,
  TierFilterSchema,
  isCustomerSort,
  type CustomerFilters,
  type CustomerPageSize,
} from '@atlas/domain/customers';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

/** How the list loads rows: numbered pages, or one long virtualized list. */
export const LIST_VIEWS = ['pages', 'infinite'] as const;
export type ListView = (typeof LIST_VIEWS)[number];

export interface CustomerListState extends CustomerFilters {
  page: number;
  pageSize: CustomerPageSize;
  view: ListView;
}

export const DEFAULT_LIST_STATE: CustomerListState = {
  search: '',
  city: '',
  tier: '',
  sort: DEFAULT_CUSTOMER_SORT,
  page: 1,
  pageSize: DEFAULT_CUSTOMER_PAGE_SIZE,
  view: 'pages',
};

function isPageSize(value: number): value is CustomerPageSize {
  return (CUSTOMER_PAGE_SIZES as readonly number[]).includes(value);
}

/**
 * Reads the list state from URL search params. Never throws: bad values fall back to defaults.
 * @example parseCustomerListSearch(new URLSearchParams('tier=gold&page=3')).page // 3
 */
export function parseCustomerListSearch(params: URLSearchParams): CustomerListState {
  const search = CustomerFiltersSchema.shape.search.safeParse(params.get('q') ?? '');
  const city = CustomerFiltersSchema.shape.city.safeParse(params.get('city') ?? '');
  const tier = TierFilterSchema.safeParse(params.get('tier') ?? '');
  const sort = params.get('sort');
  const page = Number(params.get('page') ?? '1');
  const pageSize = Number(params.get('size') ?? String(DEFAULT_CUSTOMER_PAGE_SIZE));
  const view = params.get('view');
  return {
    search: search.success ? search.data : '',
    city: city.success ? city.data : '',
    tier: tier.success ? tier.data : '',
    sort: isCustomerSort(sort) ? sort : DEFAULT_CUSTOMER_SORT,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    pageSize: isPageSize(pageSize) ? pageSize : DEFAULT_CUSTOMER_PAGE_SIZE,
    view: view === 'infinite' ? 'infinite' : 'pages',
  };
}

/**
 * Writes the state as search params, leaving out defaults.
 * @example serializeCustomerListState({ ...DEFAULT_LIST_STATE, tier: 'gold' }).toString() // 'tier=gold'
 */
export function serializeCustomerListState(state: CustomerListState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.search) params.set('q', state.search);
  if (state.city) params.set('city', state.city);
  if (state.tier) params.set('tier', state.tier);
  if (state.sort !== DEFAULT_LIST_STATE.sort) params.set('sort', state.sort);
  if (state.view !== DEFAULT_LIST_STATE.view) params.set('view', state.view);
  if (state.pageSize !== DEFAULT_LIST_STATE.pageSize) params.set('size', String(state.pageSize));
  // Page numbers only mean something in "pages" view.
  if (state.view === 'pages' && state.page !== 1) params.set('page', String(state.page));
  return params;
}

/**
 * Applies a patch. Changing anything except `page` sends the user back to page 1.
 * @example applyListPatch(state, { tier: 'gold' }).page // 1
 */
export function applyListPatch(state: CustomerListState, patch: Partial<CustomerListState>): CustomerListState {
  const next = { ...state, ...patch };
  const onlyPage = Object.keys(patch).every((key) => key === 'page');
  return onlyPage ? next : { ...next, page: patch.page ?? 1 };
}

/** The filters part of the state (what the server filters and sorts by). */
export function filtersOf(state: CustomerListState): CustomerFilters {
  return { search: state.search, city: state.city, tier: state.tier, sort: state.sort };
}

export interface UpdateOptions {
  /** Replace the current history entry instead of pushing a new one (e.g. while typing). */
  replace?: boolean;
}

/**
 * The list state from the URL plus an `update` function.
 * @example
 * const [state, update] = useCustomerListState();
 * update({ tier: 'gold' });                     // push: back button undoes it
 * update({ search: 'aisha' }, { replace: true }); // replace: no entry per keystroke
 */
export function useCustomerListState(): readonly [
  CustomerListState,
  (patch: Partial<CustomerListState>, options?: UpdateOptions) => void,
] {
  const [params, setParams] = useSearchParams();
  // WHY useMemo: the parsed object is used in query keys and effect deps; a new object on every
  // render would look like a change to anything that compares by reference.
  const state = useMemo(() => parseCustomerListSearch(params), [params]);

  const update = useCallback(
    (patch: Partial<CustomerListState>, options: UpdateOptions = {}) => {
      // WHY a functional update: two quick updates in one tick both see the latest URL.
      setParams((current) => serializeCustomerListState(applyListPatch(parseCustomerListSearch(current), patch)), {
        replace: options.replace ?? false,
      });
    },
    [setParams],
  );

  return [state, update] as const;
}

/**
 * WHAT   The customer list "query engine" of the mock back end: filter, sort, then cut out one
 *        offset page or one cursor page. It returns customer indexes, not customers.
 * WHY    Both paging styles share the same filters and sort. Keeping that logic here (and out of
 *        the HTTP handler) makes it testable and keeps the handler about HTTP only.
 * TOPIC  Offset vs cursor pagination on the server; fast paths; single responsibility.
 * HOW    - A sorted "view" maps a position (0, 1, 2...) to a customer index. Natural order needs no
 *          index; other sorts use the cached orders from `customer-index.ts`. Descending reads the
 *          same order from the end, so we never store a second copy.
 *        - Offset page: walk every position, count all matches (the total), keep the slice.
 *          The server must look at ALL rows to know the total.
 *        - Cursor page: start at the cursor position and stop after `limit` matches. No total,
 *          so the server can stop early. That is why infinite feeds prefer cursors.
 * TRADE-OFF  A linear scan of 100,000 cheap checks is a few milliseconds here; a real server would
 *        use database indexes. We keep the scan because it is easy to read.
 * SAY IT "Offset paging must count everything for the total; cursor paging can stop as soon as the page is full."
 * SEE    packages/mock-server/src/customers/handlers.ts, packages/domain/src/customers/list-query.ts
 */
import { parseSort, type CustomerFilters } from '@atlas/domain/customers';
import { CUSTOMER_COUNT, cityAt, tierAt } from '../db/index.ts';
import { loadCustomerIndex, type CustomerIndex } from './customer-index.ts';

/** Maps a position in the sorted list to a customer index. */
interface SortedView {
  readonly length: number;
  at(position: number): number;
}

const ID_SEARCH = /^cus_\d*$/;

/** True when this query needs the (expensive, lazy) name and sort index. */
function needsIndex(filters: CustomerFilters): boolean {
  const search = filters.search.toLowerCase();
  return parseSort(filters.sort).field !== 'id' || (search !== '' && !ID_SEARCH.test(search));
}

function sortedView(filters: CustomerFilters, index: CustomerIndex | null): SortedView {
  const { field, direction } = parseSort(filters.sort);
  const order = field === 'id' || !index ? null : index.order(field);
  const last = CUSTOMER_COUNT - 1;
  return {
    length: CUSTOMER_COUNT,
    at(position) {
      const p = direction === 'asc' ? position : last - position;
      return order ? (order[p] ?? 0) : p;
    },
  };
}

function matcher(filters: CustomerFilters, index: CustomerIndex | null): ((i: number) => boolean) | null {
  const search = filters.search.toLowerCase();
  const checks: ((i: number) => boolean)[] = [];
  if (filters.city) checks.push((i) => cityAt(i).city === filters.city);
  if (filters.tier) checks.push((i) => tierAt(i) === filters.tier);
  if (search) {
    if (ID_SEARCH.test(search)) {
      // Customer ids are "cus_" + 6 digits; match by prefix without generating anyone.
      checks.push((i) => `cus_${String(i + 1).padStart(6, '0')}`.startsWith(search));
    } else if (index) {
      checks.push((i) => index.names[i]?.includes(search) ?? false);
    }
  }
  if (checks.length === 0) return null;
  return (i) => checks.every((check) => check(i));
}

async function prepare(filters: CustomerFilters) {
  const index = needsIndex(filters) ? await loadCustomerIndex() : null;
  return { view: sortedView(filters, index), match: matcher(filters, index) };
}

/**
 * One offset page: the customer indexes on that page, and the total number of matches.
 * @example const { indexes, total } = await queryCustomerPage(filters, 2, 50);
 */
export async function queryCustomerPage(
  filters: CustomerFilters,
  page: number,
  pageSize: number,
): Promise<{ indexes: number[]; total: number }> {
  const { view, match } = await prepare(filters);
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  // Fast path: no filters means every position matches, so the total is known without a scan.
  if (!match) {
    const indexes: number[] = [];
    for (let p = start; p < Math.min(end, view.length); p++) indexes.push(view.at(p));
    return { indexes, total: view.length };
  }

  const indexes: number[] = [];
  let total = 0;
  for (let p = 0; p < view.length; p++) {
    const i = view.at(p);
    if (!match(i)) continue;
    if (total >= start && total < end) indexes.push(i);
    total++;
  }
  return { indexes, total };
}

/**
 * One cursor page: up to `limit` matches starting at `position`, and where the next page starts
 * (null when the end was reached).
 * @example const { indexes, next } = await queryCustomerCursor(filters, 0, 100);
 */
export async function queryCustomerCursor(
  filters: CustomerFilters,
  position: number,
  limit: number,
): Promise<{ indexes: number[]; next: number | null }> {
  const { view, match } = await prepare(filters);
  const indexes: number[] = [];
  let p = position;
  // WHY stop early: unlike offset paging we never need the total, so we scan only what we return.
  for (; p < view.length && indexes.length < limit; p++) {
    const i = view.at(p);
    if (!match || match(i)) indexes.push(i);
  }
  return { indexes, next: p < view.length ? p : null };
}

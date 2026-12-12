/**
 * WHAT   A lazy search and sort index over all 100,000 seeded customers.
 * WHY    Customers are generated on demand from their index (no table in memory). Filtering by
 *        city or tier is cheap (a hash), but searching by name or sorting by lifetime value needs
 *        every customer generated once. Doing that on every request would take seconds.
 * TOPIC  Indexing; lazy initialisation; cooperative scheduling (yielding to the event loop).
 * HOW    The first request that needs names or sort values builds the index ONCE:
 *        - one pass over all customers stores the lower-case name, lifetime value and last-seen
 *          time in compact arrays (typed arrays for numbers);
 *        - the pass runs in chunks and yields between them, so the page stays responsive
 *          (MSW resolvers run on the main thread in the browser);
 *        - every caller awaits the same promise, so two requests never build it twice.
 *        Sorted orders are computed on first use and cached as `Uint32Array`s.
 * TRADE-OFF  The first search pays a one-time cost (about two seconds of CPU in our Node tests),
 *        which the UI shows as a normal loading state. A real back end would keep a database index.
 *        Building in a Web Worker would avoid main-thread work, but MSW handlers cannot move there.
 * SAY IT "Build the index lazily, once, in chunks, and share the promise so concurrent callers wait together."
 * SEE    packages/mock-server/src/db/customers.ts, packages/mock-server/src/customers/query.ts
 */
import type { CustomerSortField } from '@atlas/domain/customers';
import { CUSTOMER_COUNT, getCustomer } from '../db/index.ts';

export interface CustomerIndex {
  /** "first last" in lower case, by customer index. */
  readonly names: readonly string[];
  readonly lifetimeValue: Float64Array;
  readonly lastSeenAt: Float64Array;
  /** Customer indexes in ascending order of the field (ties broken by index). Cached. */
  order(field: CustomerSortField): Uint32Array;
}

const CHUNK = 2_000;
let building: Promise<CustomerIndex> | null = null;

/** Gives the browser (or Node) a chance to run other work between chunks. */
function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function build(): Promise<CustomerIndex> {
  const names: string[] = new Array<string>(CUSTOMER_COUNT);
  const lifetimeValue = new Float64Array(CUSTOMER_COUNT);
  const lastSeenAt = new Float64Array(CUSTOMER_COUNT);

  for (let start = 0; start < CUSTOMER_COUNT; start += CHUNK) {
    const end = Math.min(start + CHUNK, CUSTOMER_COUNT);
    for (let i = start; i < end; i++) {
      const customer = getCustomer(i);
      if (!customer) continue;
      names[i] = `${customer.firstName} ${customer.lastName}`.toLowerCase();
      lifetimeValue[i] = customer.lifetimeValue;
      lastSeenAt[i] = Date.parse(customer.lastSeenAt);
    }
    // WHY yield: one long loop would freeze the page for seconds; chunks keep it interactive.
    await yieldToEventLoop();
  }

  const orders = new Map<CustomerSortField, Uint32Array>();
  const naturalOrder = (): Uint32Array => Uint32Array.from({ length: CUSTOMER_COUNT }, (_, i) => i);

  return {
    names,
    lifetimeValue,
    lastSeenAt,
    order(field) {
      const cached = orders.get(field);
      if (cached) return cached;
      const order = naturalOrder();
      if (field === 'name') {
        // WHY a Collator: localeCompare per call is slow; one Intl.Collator is reused.
        const collator = new Intl.Collator('en');
        order.sort((a, b) => collator.compare(names[a] ?? '', names[b] ?? '') || a - b);
      } else if (field === 'lifetimeValue') {
        order.sort((a, b) => (lifetimeValue[a] ?? 0) - (lifetimeValue[b] ?? 0) || a - b);
      } else if (field === 'lastSeenAt') {
        order.sort((a, b) => (lastSeenAt[a] ?? 0) - (lastSeenAt[b] ?? 0) || a - b);
      }
      orders.set(field, order);
      return order;
    },
  };
}

/**
 * Returns the shared index, building it on first call.
 * @example const index = await loadCustomerIndex(); index.order('name');
 */
export function loadCustomerIndex(): Promise<CustomerIndex> {
  // WHY store the promise, not the result: a second request that arrives during the build
  // awaits the same work instead of starting a second build.
  building ??= build();
  return building;
}

/**
 * WHAT   The customer "table" of the mock back end: 100,000 customers created on demand.
 * WHY    The customer list must feel like a real, large data set (paging, virtualisation),
 *        but allocating 100,000 objects at start-up would freeze the page.
 * TOPIC  Lazy generation; deterministic data; memoisation with a bounded cache.
 * HOW    Customer number i is generated from seed i, so `getCustomer(i)` always returns the
 *        same person. A small LRU-style cache keeps recently used customers.
 *        Cheap fields (city, tier) come from a hash so list filters can scan fast.
 *        Edits (tags, consent) are stored as small patches on top of the generated data.
 * TRADE-OFF  Searching by name still has to generate each customer it checks; a real server
 *        would use an index.
 * SAY IT "The data is a pure function of the index, so it is huge, stable and costs no memory."
 * SEE    packages/mock-server/src/db/seed.ts, packages/domain/src/entities/customer.ts
 */
import {
  ID_PREFIX,
  makeCustomerId,
  makeIdentityNodeId,
  type Customer,
  type CustomerEvent,
  type CustomerId,
  type CustomerTier,
  type Identifier,
  CHANNELS,
  CUSTOMER_TIERS,
  EVENT_TYPES,
} from '@atlas/domain';
import { CITIES, EMAIL_DOMAINS, FIRST_NAMES, LAST_NAMES, REFERENCE_DATE, TAGS, hashInt, rngFor } from './seed.ts';

export const CUSTOMER_COUNT = 100_000;

const DAY_MS = 86_400_000;
const CACHE_LIMIT = 2_000;
const cache = new Map<number, Customer>();
const patches = new Map<number, Partial<Pick<Customer, 'tags' | 'consent'>>>();

/** Customer id for an index. @example customerIdAt(0) // 'cus_000001' */
export function customerIdAt(index: number): CustomerId {
  return makeCustomerId(`${ID_PREFIX.customer}${String(index + 1).padStart(6, '0')}`);
}

/**
 * Index for a customer id, or null when the id is not one of ours.
 * @example indexOfCustomerId('cus_000001') // 0
 */
export function indexOfCustomerId(id: string): number | null {
  if (!id.startsWith(ID_PREFIX.customer)) return null;
  const n = Number(id.slice(ID_PREFIX.customer.length));
  if (!Number.isInteger(n) || n < 1 || n > CUSTOMER_COUNT) return null;
  return n - 1;
}

/** Item at `n` modulo the length; throws on an empty list (a programming error). */
function pick<T>(items: readonly T[], n: number): T {
  const item = items[n % items.length];
  if (item === undefined) throw new Error('pick() needs a non-empty list');
  return item;
}

/** City of a customer without generating it (fast filter). @example cityAt(5).city */
export function cityAt(index: number): (typeof CITIES)[number] {
  return pick(CITIES, hashInt(index));
}

/** Tier of a customer without generating it (fast filter). @example tierAt(5) */
export function tierAt(index: number): CustomerTier {
  // Skewed: most customers are bronze, few are platinum.
  const r = hashInt(index * 31 + 7) % 100;
  const tier = r < 50 ? 0 : r < 80 ? 1 : r < 95 ? 2 : 3;
  return CUSTOMER_TIERS[tier];
}

function generate(index: number): Customer {
  const rng = rngFor(index);
  const firstName = rng.helpers.arrayElement(FIRST_NAMES);
  const lastName = rng.helpers.arrayElement(LAST_NAMES);
  const handle = `${firstName}.${lastName.replace(/\s+/g, '')}${String(index % 1000)}`.toLowerCase();
  const email = `${handle}@${rng.helpers.arrayElement(EMAIL_DOMAINS)}`;
  const phone = `+971 5${String(rng.number.int({ min: 0, max: 9 }))} ${String(rng.number.int({ min: 100, max: 999 }))} ${String(rng.number.int({ min: 1000, max: 9999 }))}`;
  const createdAt = new Date(REFERENCE_DATE.getTime() - rng.number.int({ min: 1, max: 900 }) * DAY_MS);
  const lastSeenAt = new Date(REFERENCE_DATE.getTime() - rng.number.int({ min: 0, max: 60 }) * DAY_MS);
  const { city, country } = cityAt(index);
  const tier = tierAt(index);

  // 1-6 identifiers: always email and phone, plus some devices, a cookie or a loyalty id.
  const extra = rng.number.int({ min: 0, max: 4 });
  const identifiers: Identifier[] = [
    {
      type: 'email',
      id: makeIdentityNodeId(`idn_${String(index)}_0`),
      value: email,
      firstSeenAt: createdAt.toISOString(),
    },
    {
      type: 'phone',
      id: makeIdentityNodeId(`idn_${String(index)}_1`),
      value: phone,
      firstSeenAt: createdAt.toISOString(),
    },
  ];
  for (let k = 0; k < extra; k++) {
    const id = makeIdentityNodeId(`idn_${String(index)}_${String(k + 2)}`);
    const firstSeenAt = new Date(createdAt.getTime() + rng.number.int({ min: 0, max: 30 }) * DAY_MS).toISOString();
    const kind = rng.helpers.arrayElement(['device', 'cookie', 'loyaltyId'] as const);
    if (kind === 'device') {
      identifiers.push({
        type: 'device',
        id,
        value: `dev-${rng.string.alphanumeric(10)}`,
        firstSeenAt,
        platform: rng.helpers.arrayElement(['ios', 'android', 'web'] as const),
      });
    } else if (kind === 'cookie') {
      identifiers.push({ type: 'cookie', id, value: `ck-${rng.string.alphanumeric(12)}`, firstSeenAt });
    } else {
      identifiers.push({
        type: 'loyaltyId',
        id,
        value: `LY-${String(rng.number.int({ min: 100000, max: 999999 }))}`,
        firstSeenAt,
      });
    }
  }

  const tierFactor = { bronze: 1, silver: 3, gold: 8, platinum: 20 }[tier];
  return {
    id: customerIdAt(index),
    firstName,
    lastName,
    email,
    phone,
    city,
    country,
    tier,
    lifetimeValue: rng.number.int({ min: 50, max: 900 }) * tierFactor,
    createdAt: createdAt.toISOString(),
    lastSeenAt: lastSeenAt.toISOString(),
    consent: {
      email: rng.datatype.boolean({ probability: 0.7 }),
      sms: rng.datatype.boolean({ probability: 0.4 }),
      ads: rng.datatype.boolean({ probability: 0.5 }),
    },
    tags: rng.helpers.arrayElements(TAGS, { min: 0, max: 3 }),
    identifiers,
  };
}

/**
 * Returns customer number `index` (0-based), or null when out of range.
 * @example
 * const first = getCustomer(0);
 */
export function getCustomer(index: number): Customer | null {
  if (!Number.isInteger(index) || index < 0 || index >= CUSTOMER_COUNT) return null;
  let customer = cache.get(index);
  if (!customer) {
    customer = generate(index);
    cache.set(index, customer);
    // WHY a limit: scanning all customers must not keep 100,000 objects alive.
    if (cache.size > CACHE_LIMIT) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
  }
  const patch = patches.get(index);
  return patch ? { ...customer, ...patch } : customer;
}

/**
 * Looks a customer up by id.
 * @example getCustomerById('cus_000042')
 */
export function getCustomerById(id: string): Customer | null {
  const index = indexOfCustomerId(id);
  return index === null ? null : getCustomer(index);
}

/**
 * Stores an edit (tags or consent) for a customer. Returns the updated customer.
 * @example updateCustomer('cus_000001', { tags: ['vip'] })
 */
export function updateCustomer(id: string, patch: Partial<Pick<Customer, 'tags' | 'consent'>>): Customer | null {
  const index = indexOfCustomerId(id);
  if (index === null) return null;
  patches.set(index, { ...patches.get(index), ...patch });
  return getCustomer(index);
}

/**
 * The event history of one customer, newest first (5-40 events, deterministic).
 * @example getCustomerEvents('cus_000001').slice(0, 20)
 */
export function getCustomerEvents(id: string): CustomerEvent[] {
  const index = indexOfCustomerId(id);
  const customer = index === null ? null : getCustomer(index);
  if (index === null || !customer) return [];
  const rng = rngFor(1_000_000 + index);
  const count = rng.number.int({ min: 5, max: 40 });
  const events: CustomerEvent[] = [];
  for (let k = 0; k < count; k++) {
    const type = rng.helpers.arrayElement(EVENT_TYPES);
    const occurredAt = new Date(REFERENCE_DATE.getTime() - rng.number.int({ min: 0, max: 120 * 24 * 60 }) * 60_000);
    events.push({
      id: `evt_${String(index)}_${String(k)}`,
      customerId: customer.id,
      type,
      channel: rng.helpers.arrayElement(CHANNELS),
      city: customer.city,
      occurredAt: occurredAt.toISOString(),
      properties: type === 'purchase' ? { amount: rng.number.int({ min: 20, max: 2000 }), currency: 'AED' } : {},
    });
  }
  return events.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

let liveCounter = 0;

/**
 * Creates one random live event "now" for the WebSocket stream (not seeded: live data varies).
 * @example const event = createLiveEvent(Date.now());
 */
export function createLiveEvent(now: number): CustomerEvent {
  const index = Math.floor(Math.random() * CUSTOMER_COUNT);
  const type = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)] ?? 'page_view';
  liveCounter++;
  return {
    id: `live_${String(now)}_${String(liveCounter)}`,
    customerId: customerIdAt(index),
    type,
    channel: CHANNELS[Math.floor(Math.random() * CHANNELS.length)] ?? 'web',
    city: cityAt(index).city,
    occurredAt: new Date(now).toISOString(),
    properties: type === 'purchase' ? { amount: Math.round(20 + Math.random() * 1500), currency: 'AED' } : {},
  };
}

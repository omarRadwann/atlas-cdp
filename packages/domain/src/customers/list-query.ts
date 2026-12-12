/**
 * WHAT   The contract of the customer list API: filters, sort, offset and cursor queries, and the
 *        response schemas for lists, events, activity, patches and bulk tagging.
 * WHY    The portal builds these queries and the mock server parses them. If both sides read the
 *        same zod schemas, a renamed field fails the type check on both sides at once.
 * TOPIC  zod as a shared contract; template literal types; offset vs cursor pagination.
 * HOW    - A sort is a field name, optionally prefixed with "-" for descending ("-lifetimeValue").
 *          The type `CustomerSort` is built with a template literal type from the field list.
 *        - `CustomerFiltersSchema` holds what both paging styles share (search, city, tier, sort).
 *          The offset query adds `page` + `pageSize`; the cursor query adds `cursor` + `limit`.
 *        - `z.coerce.number()` turns query-string text ("2") into a number on the server.
 * TRADE-OFF  A string sort ("-name") is compact in URLs but needs a small parser; an object
 *        ({ field, direction }) is clearer in code but ugly in a URL. We keep the string on the
 *        wire and offer `parseSort` / `formatSort` to convert.
 * SAY IT "The query contract lives in one zod schema that both the client and the server import."
 * SEE    packages/mock-server/src/customers/handlers.ts, apps/portal/src/features/customers/api.ts
 */
import { z } from 'zod';
import { cursorPageSchema, paginatedSchema } from '../core/pagination.ts';
import {
  ChannelSchema,
  ConsentSchema,
  CustomerEventSchema,
  CustomerSchema,
  CustomerTierSchema,
} from '../entities/customer.ts';
import { TagSchema } from './tags.ts';

/** Fields the server can sort by. `id` is the natural (creation) order and costs nothing. */
export const CUSTOMER_SORT_FIELDS = ['id', 'name', 'lifetimeValue', 'lastSeenAt'] as const;
export type CustomerSortField = (typeof CUSTOMER_SORT_FIELDS)[number];

/**
 * A sort on the wire: "name" is ascending, "-name" is descending.
 * WHY a template literal type: the compiler lists all 8 valid strings for us, so a typo like
 * "-lifetimevalue" is a type error, not a silent "unsorted" bug.
 */
export type CustomerSort = CustomerSortField | `-${CustomerSortField}`;

export type SortDirection = 'asc' | 'desc';

/** The default sort: natural order, ascending. */
export const DEFAULT_CUSTOMER_SORT: CustomerSort = 'id';

/** Page sizes the offset API accepts. A fixed list keeps the cache small and the URL tidy. */
export const CUSTOMER_PAGE_SIZES = [25, 50, 100] as const;
export type CustomerPageSize = (typeof CUSTOMER_PAGE_SIZES)[number];
export const DEFAULT_CUSTOMER_PAGE_SIZE: CustomerPageSize = 50;

/** Cursor page size limits (infinite scroll). */
export const CUSTOMER_CURSOR_LIMIT = { default: 100, max: 500 } as const;

function isSortField(value: string): value is CustomerSortField {
  return (CUSTOMER_SORT_FIELDS as readonly string[]).includes(value);
}

/**
 * Type guard for a sort string.
 * @example isCustomerSort('-name') // true
 * @example isCustomerSort('email') // false
 */
export function isCustomerSort(value: unknown): value is CustomerSort {
  if (typeof value !== 'string') return false;
  return isSortField(value.startsWith('-') ? value.slice(1) : value);
}

/**
 * Splits a sort string into field and direction.
 * @example parseSort('-lifetimeValue') // { field: 'lifetimeValue', direction: 'desc' }
 */
export function parseSort(sort: CustomerSort): { field: CustomerSortField; direction: SortDirection } {
  if (sort.startsWith('-')) {
    const field = sort.slice(1);
    // The guard cannot fail for a valid CustomerSort; it only narrows the sliced string.
    if (isSortField(field)) return { field, direction: 'desc' };
  }
  return { field: isSortField(sort) ? sort : 'id', direction: 'asc' };
}

/**
 * Joins a field and direction into a sort string.
 * @example formatSort('name', 'desc') // '-name'
 */
export function formatSort(field: CustomerSortField, direction: SortDirection): CustomerSort {
  return direction === 'desc' ? `-${field}` : field;
}

/** zod schema for a sort string. `z.custom` lets the schema output our template literal type. */
export const CustomerSortSchema = z.custom<CustomerSort>(isCustomerSort, { error: 'Unknown sort' });

/** Tier filter: one tier, or '' for "all tiers". */
export const TierFilterSchema = z.union([CustomerTierSchema, z.literal('')]);

/**
 * Filters shared by both paging styles.
 * @example CustomerFiltersSchema.parse({ search: 'aisha', tier: 'gold' })
 */
export const CustomerFiltersSchema = z.object({
  search: z.string().trim().max(100).default(''),
  /** City name, or '' for all cities. */
  city: z.string().max(60).default(''),
  tier: TierFilterSchema.default(''),
  sort: CustomerSortSchema.default(DEFAULT_CUSTOMER_SORT),
});
export type CustomerFilters = z.infer<typeof CustomerFiltersSchema>;

/** Offset query: `?page=3&pageSize=50` plus filters. */
export const CustomerPageQuerySchema = CustomerFiltersSchema.extend({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((n) => (CUSTOMER_PAGE_SIZES as readonly number[]).includes(n), 'Unsupported page size')
    .default(DEFAULT_CUSTOMER_PAGE_SIZE),
});
export type CustomerPageQuery = z.infer<typeof CustomerPageQuerySchema>;

/** Cursor query: `?cursor=abc&limit=100` plus filters. No cursor = first page. */
export const CustomerCursorQuerySchema = CustomerFiltersSchema.extend({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(CUSTOMER_CURSOR_LIMIT.max).default(CUSTOMER_CURSOR_LIMIT.default),
});
export type CustomerCursorQuery = z.infer<typeof CustomerCursorQuerySchema>;

/** Response of the offset list. */
export const CustomerListPageSchema = paginatedSchema(CustomerSchema);
export type CustomerListPage = z.infer<typeof CustomerListPageSchema>;

/** Response of the cursor list (infinite scroll). There is no total: the server never counts. */
export const CustomerCursorPageSchema = cursorPageSchema(CustomerSchema);
export type CustomerCursorPage = z.infer<typeof CustomerCursorPageSchema>;

/** Response of `GET /api/customers/:id/events` (newest first). */
export const CustomerEventPageSchema = cursorPageSchema(CustomerEventSchema);
export type CustomerEventPage = z.infer<typeof CustomerEventPageSchema>;

/** Options for the filter dropdowns. */
export const CustomerFacetsSchema = z.object({
  cities: z.array(z.string()),
  tags: z.array(z.string()),
});
export type CustomerFacets = z.infer<typeof CustomerFacetsSchema>;

/**
 * Count per channel; every channel is present (0 when unused).
 * WHY z.record with an enum key: in zod 4 it is exhaustive, so a missing channel fails parsing,
 * and the output type is `Record<Channel, number>` with no optional keys.
 */
export const ChannelCountsSchema = z.record(ChannelSchema, z.number().int().min(0));

/** Response of `GET /api/customers/:id/activity`: small numbers for the Customer 360 charts. */
export const CustomerActivitySchema = z.object({
  eventCount: z.number().int().min(0),
  purchaseCount: z.number().int().min(0),
  purchaseTotal: z.number().min(0),
  /** Events per week, oldest week first. */
  weekly: z.array(z.number().int().min(0)),
  /** ISO date of the last day of the newest week. */
  weekEndingAt: z.iso.datetime().nullable(),
  byChannel: ChannelCountsSchema,
});
export type CustomerActivity = z.infer<typeof CustomerActivitySchema>;

/**
 * Body of `PATCH /api/customers/:id`. Tags replace the list; consent is merged key by key.
 * @example CustomerPatchSchema.parse({ consent: { sms: true } })
 */
export const CustomerPatchSchema = z
  .object({
    tags: z.array(TagSchema).max(20).optional(),
    consent: ConsentSchema.partial().optional(),
  })
  .refine((patch) => patch.tags !== undefined || patch.consent !== undefined, 'Send tags or consent');
export type CustomerPatch = z.infer<typeof CustomerPatchSchema>;

/** Body of `POST /api/customers/bulk-tag`: add tags to many customers in one request. */
export const BulkTagRequestSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(1000),
  tags: z.array(TagSchema).min(1).max(5),
});
export type BulkTagRequest = z.infer<typeof BulkTagRequestSchema>;

export const BulkTagResponseSchema = z.object({
  updated: z.number().int().min(0),
  notFound: z.array(z.string()),
});
export type BulkTagResponse = z.infer<typeof BulkTagResponseSchema>;

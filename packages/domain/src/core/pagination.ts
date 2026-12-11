/**
 * WHAT   Two page shapes: `Paginated<T>` (offset paging) and `CursorPage<T>` (cursor paging).
 * WHY    The customer list shows both, so the reader can compare them.
 * TOPIC  API design: offset vs cursor pagination; generic zod schemas.
 * HOW    Offset: "give me page 3 of size 50", plus the total. Easy to jump to any page.
 *        Cursor: "give me 50 items after this cursor". Stable when rows are inserted, and the
 *        server does not need to count everything. Both schemas are functions that take
 *        the item schema, so one helper works for any entity.
 * TRADE-OFF  Offset paging can skip or repeat rows when data changes; cursor paging cannot
 *        jump to page N.
 * SAY IT "Offset is good for tables with page numbers; cursors are good for infinite feeds."
 * SEE    learn/performance/virtualization
 */
import { z } from 'zod';

export type Paginated<T> = {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
};

export type CursorPage<T> = {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
};

/**
 * Builds a zod schema for an offset page of the given item schema.
 * @example
 * const CustomerPageSchema = paginatedSchema(CustomerSchema);
 */
export function paginatedSchema<S extends z.ZodType>(item: S) {
  return z.object({
    items: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  });
}

/**
 * Builds a zod schema for a cursor page of the given item schema.
 * @example
 * const EventPageSchema = cursorPageSchema(CustomerEventSchema);
 */
export function cursorPageSchema<S extends z.ZodType>(item: S) {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  });
}

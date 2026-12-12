/**
 * WHAT   Opaque cursors for the customer list and the event timeline.
 * WHY    A cursor tells the server "continue after here". If the client could read or build it,
 *        clients would start to depend on its insides and we could never change them.
 * TOPIC  API design: opaque cursors; base64url; validating untrusted input.
 * HOW    The server packs a small JSON object (a position plus the sort it belongs to) into
 *        base64url text. On the way back it decodes and checks it with zod. A cursor made for
 *        another sort is rejected, because its position means nothing in a different order.
 * TRADE-OFF  A position cursor is simple, but if rows are inserted before the position the next
 *        page shifts. A real server would use a keyset cursor (the last row's sort value + id);
 *        our data never changes order, so a position is enough and easier to read.
 * SAY IT "Cursors are opaque on purpose: the client passes them back, it never builds them."
 * SEE    packages/mock-server/src/customers/query.ts, packages/domain/src/core/pagination.ts
 */
import { z } from 'zod';

const ListCursorSchema = z.object({ p: z.number().int().min(0), s: z.string() });
const OffsetCursorSchema = z.object({ o: z.number().int().min(0) });

function encode(value: unknown): string {
  // base64url: safe in a URL without extra escaping.
  return btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decode(cursor: string): unknown {
  try {
    const base64 = cursor.replaceAll('-', '+').replaceAll('_', '/');
    return JSON.parse(atob(base64)) as unknown;
  } catch {
    return null;
  }
}

/**
 * Cursor for the customer list: a position in the sorted order.
 * @example encodeListCursor(200, '-name')
 */
export function encodeListCursor(position: number, sort: string): string {
  return encode({ p: position, s: sort });
}

/**
 * Reads a list cursor. Returns null when it is broken or was made for another sort.
 * @example decodeListCursor(cursor, '-name') // 200
 */
export function decodeListCursor(cursor: string, sort: string): number | null {
  const parsed = ListCursorSchema.safeParse(decode(cursor));
  if (!parsed.success || parsed.data.s !== sort) return null;
  return parsed.data.p;
}

/**
 * Cursor for a simple list (the event timeline): an offset.
 * @example encodeOffsetCursor(10)
 */
export function encodeOffsetCursor(offset: number): string {
  return encode({ o: offset });
}

/**
 * Reads an offset cursor, or null when it is broken.
 * @example decodeOffsetCursor(encodeOffsetCursor(10)) // 10
 */
export function decodeOffsetCursor(cursor: string): number | null {
  const parsed = OffsetCursorSchema.safeParse(decode(cursor));
  return parsed.success ? parsed.data.o : null;
}

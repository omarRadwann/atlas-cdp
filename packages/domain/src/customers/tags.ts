/**
 * WHAT   Tag rules: what a valid tag looks like, how to clean user input, and how to merge lists.
 * WHY    Tags are typed by people ("High Value ", "high-value"). Without one rule the same tag
 *        appears twice with different spelling, and segments that filter by tag miss people.
 * TOPIC  Pure functions; immutable list updates; normalising user input at the edge.
 * HOW    A tag is lower-case letters, digits and dashes, 1-24 characters.
 *        `normalizeTag` turns free text into that shape (or null). `mergeTags` adds without
 *        duplicates and keeps the original order. Both the bulk-tag dialog and the server use them.
 * TRADE-OFF  Forcing a "slug" shape loses capitals and spaces. A free-form label would look nicer,
 *        but would make matching and de-duplication much harder.
 * SAY IT "Normalise user input once, at the edge, so the rest of the system compares clean values."
 * SEE    packages/domain/src/customers/list-query.ts, apps/portal/src/features/customers/components/BulkTagDialog.tsx
 */
import { z } from 'zod';

const TAG_PATTERN = /^[a-z0-9][a-z0-9-]{0,23}$/;

/** A valid tag, e.g. "high-value". */
export const TagSchema = z.string().regex(TAG_PATTERN, 'Use 1-24 lower-case letters, digits or dashes');

/**
 * Cleans free text into a tag, or returns null when nothing valid is left.
 * @example normalizeTag('  High Value! ') // 'high-value'
 * @example normalizeTag('!!!') // null
 */
export function normalizeTag(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return TAG_PATTERN.test(cleaned) ? cleaned : null;
}

/**
 * Splits "vip, high value" into clean, unique tags.
 * @example parseTagInput('vip, High value, vip') // ['vip', 'high-value']
 */
export function parseTagInput(input: string): string[] {
  const tags = input.split(',').map(normalizeTag);
  return mergeTags(
    [],
    tags.filter((tag): tag is string => tag !== null),
  );
}

/**
 * Adds tags to a list without duplicates. Returns a NEW array (the input is not changed).
 * @example mergeTags(['vip'], ['new', 'vip']) // ['vip', 'new']
 */
export function mergeTags(existing: readonly string[], added: readonly string[]): string[] {
  const result = [...existing];
  for (const tag of added) {
    if (!result.includes(tag)) result.push(tag);
  }
  return result;
}

/**
 * Removes one tag. Returns a NEW array.
 * @example removeTag(['vip', 'new'], 'vip') // ['new']
 */
export function removeTag(existing: readonly string[], tag: string): string[] {
  return existing.filter((t) => t !== tag);
}

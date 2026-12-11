/**
 * WHAT   Query keys for app-level data, and the key convention every feature follows.
 * WHY    TanStack Query caches by key. Hand-written string arrays drift apart, and then
 *        `invalidateQueries` misses data. A key factory gives one source of truth per feature.
 * TOPIC  TanStack Query: query key factories; hierarchical invalidation.
 * HOW    Keys go from general to specific: ['customers'] > ['customers','list',{filters}] >
 *        ['customers','detail',id]. Invalidating ['customers'] refreshes all of them.
 *        Each feature writes its own factory in its `api.ts` (see FOUNDATION-GUIDE.md).
 *        `as const` keeps the exact tuple types.
 * SAY IT "Keys are hierarchical, so invalidating a prefix refreshes everything below it."
 * SEE    docs/FOUNDATION-GUIDE.md, learn/state/server-vs-client-state
 * TRADE-OFF  Factories are a little more code than inline arrays, but keys can never drift between read and invalidate.
 */

export const appKeys = {
  all: ['app'] as const,
  session: () => [...appKeys.all, 'session'] as const,
  flags: () => [...appKeys.all, 'flags'] as const,
  devSettings: () => [...appKeys.all, 'dev-settings'] as const,
};

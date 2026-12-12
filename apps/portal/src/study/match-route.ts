/**
 * WHAT   Picks the Study page for the current URL path.
 * WHY    The panel shows the cards for the page you are on. Two patterns can match one path
 *        ('/identity/sample' and '/identity/:customerId'), so the more specific one must win.
 * TOPIC  Route matching with React Router's `matchPath`; ranking patterns by specificity.
 * HOW    1. Collect every (pattern, page) pair.
 *        2. Sort: segment by segment, a static segment beats a `:param`, which beats `*`;
 *           when all compared segments tie, the longer pattern comes first.
 *        3. The first pattern that `matchPath` accepts (whole path) wins.
 *        4. No match: the 'overview' page (or any page with no routes).
 *        The path is the router's pathname, which is already without the `/atlas-cdp` base.
 * TRADE-OFF  We rank the patterns ourselves instead of building a router; React Router ranks
 *        routes in a similar way internally, but that ranking is not a public API.
 * SAY IT "Static segments beat params, so '/identity/sample' wins over '/identity/:customerId'."
 * SEE    apps/portal/src/study/__tests__/match-route.test.ts
 */
import { matchPath } from 'react-router';
import type { StudyPage } from './content/types.ts';

/** Score of one segment: static 3, param 2, splat 1. */
function segmentScore(segment: string): number {
  if (segment === '*') return 1;
  if (segment.startsWith(':')) return 2;
  return 3;
}

function segments(pattern: string): string[] {
  return pattern.split('/').filter(Boolean);
}

/**
 * Sort comparator: more specific patterns first.
 * @example ['/a/:id', '/a/b'].sort(compareSpecificity) // ['/a/b', '/a/:id']
 */
export function compareSpecificity(a: string, b: string): number {
  const sa = segments(a);
  const sb = segments(b);
  const n = Math.min(sa.length, sb.length);
  for (let i = 0; i < n; i++) {
    const diff = segmentScore(sb[i] ?? '') - segmentScore(sa[i] ?? '');
    if (diff !== 0) return diff;
  }
  return sb.length - sa.length;
}

export interface RouteIndex {
  readonly entries: readonly { readonly pattern: string; readonly page: StudyPage }[];
  readonly fallback: StudyPage | null;
}

/**
 * Builds the sorted pattern list once (pages do not change while the app runs).
 * @example const index = buildRouteIndex(studyPages);
 */
export function buildRouteIndex(pages: readonly StudyPage[]): RouteIndex {
  const entries = pages.flatMap((page) => page.routes.map((pattern) => ({ pattern, page })));
  entries.sort((a, b) => compareSpecificity(a.pattern, b.pattern));
  const fallback = pages.find((p) => p.id === 'overview') ?? pages.find((p) => p.routes.length === 0) ?? null;
  return { entries, fallback };
}

/**
 * The Study page for a path, or the fallback.
 * @example pageForPath(index, '/identity/sample')?.id // 'identity-sample'
 */
export function pageForPath(index: RouteIndex, pathname: string): StudyPage | null {
  for (const { pattern, page } of index.entries) {
    if (matchPath({ path: pattern, end: true }, pathname)) return page;
  }
  return index.fallback;
}

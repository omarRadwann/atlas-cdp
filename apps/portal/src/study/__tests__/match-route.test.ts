/**
 * WHAT   Tests for picking the Study page for a URL path.
 * WHY    '/identity/sample' must not be explained as a customer's graph; unknown paths fall back
 *        to the overview.
 * TOPIC  Unit tests for route ranking with matchPath.
 */
import { describe, expect, it } from 'vitest';
import { buildRouteIndex, compareSpecificity, pageForPath } from '../match-route.ts';
import { page } from './fixtures.ts';

const overview = page({ id: 'overview', routes: [] });
const graph = page({ id: 'identity-graph', routes: ['/identity/:customerId'] });
const sample = page({ id: 'identity-sample', routes: ['/identity/sample'] });
const identityHome = page({ id: 'identity', routes: ['/identity'] });
const customers = page({ id: 'customers', routes: ['/customers', '/customers/:customerId'] });
const home = page({ id: 'home', routes: ['/'] });

describe('compareSpecificity', () => {
  it('puts static segments before params, and longer patterns first on a tie', () => {
    const sorted = ['/identity/:customerId', '/identity', '/identity/sample', '/a/*'].sort(compareSpecificity);
    expect(sorted).toEqual(['/identity/sample', '/identity/:customerId', '/a/*', '/identity']);
  });
});

describe('pageForPath', () => {
  // Order on purpose: the param page comes before the static one.
  const index = buildRouteIndex([overview, graph, sample, identityHome, customers, home]);

  it('picks the most specific match', () => {
    expect(pageForPath(index, '/identity/sample')?.id).toBe('identity-sample');
    expect(pageForPath(index, '/identity/cus_000001')?.id).toBe('identity-graph');
    expect(pageForPath(index, '/identity')?.id).toBe('identity');
    expect(pageForPath(index, '/customers/cus_1')?.id).toBe('customers');
    expect(pageForPath(index, '/')?.id).toBe('home');
  });

  it('falls back to the overview page', () => {
    expect(pageForPath(index, '/study')?.id).toBe('overview');
    expect(pageForPath(buildRouteIndex([graph]), '/nope')).toBeNull();
  });
});

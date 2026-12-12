/**
 * WHAT   Unit tests for the customer query-key factory and the query-string helper.
 * WHY    Invalidation works by key PREFIX. If a key stops starting with its parent, a mutation
 *        silently stops refreshing it. These tests pin the hierarchy down.
 * TOPIC  Testing TanStack Query keys with the library's own matcher (`partialMatchKey`).
 */
import type { CustomerFilters } from '@atlas/domain/customers';
import { partialMatchKey } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { customerKeys, filtersToQuery } from '../api.ts';

const filters: CustomerFilters = { search: 'aisha', city: 'Doha', tier: 'gold', sort: '-name' };

describe('customerKeys', () => {
  it('builds keys from general to specific', () => {
    expect(customerKeys.all).toEqual(['customers']);
    expect(customerKeys.paged({ ...filters, page: 2, pageSize: 50 })).toEqual([
      'customers',
      'list',
      'paged',
      { ...filters, page: 2, pageSize: 50 },
    ]);
    expect(customerKeys.events('cus_000001')).toEqual(['customers', 'detail', 'cus_000001', 'events']);
  });

  it('lets one prefix invalidate both list modes but not details', () => {
    const lists = customerKeys.lists();
    expect(partialMatchKey(customerKeys.paged({ ...filters, page: 1, pageSize: 25 }), lists)).toBe(true);
    expect(partialMatchKey(customerKeys.infinite(filters), lists)).toBe(true);
    expect(partialMatchKey(customerKeys.detail('cus_000001'), lists)).toBe(false);
  });

  it('nests events and activity under their customer, and only that customer', () => {
    const detail = customerKeys.detail('cus_000001');
    expect(partialMatchKey(customerKeys.events('cus_000001'), detail)).toBe(true);
    expect(partialMatchKey(customerKeys.activity('cus_000001'), detail)).toBe(true);
    expect(partialMatchKey(customerKeys.events('cus_000002'), detail)).toBe(false);
  });

  it('treats different filters as different cache entries', () => {
    const a = customerKeys.infinite(filters);
    const b = customerKeys.infinite({ ...filters, tier: 'silver' });
    expect(partialMatchKey(a, b)).toBe(false);
  });
});

describe('filtersToQuery', () => {
  it('drops empty filters so URLs stay short', () => {
    expect(filtersToQuery({ search: '', city: 'Doha', tier: '', sort: 'id' })).toEqual({
      search: undefined,
      city: 'Doha',
      tier: undefined,
      sort: 'id',
    });
  });
});

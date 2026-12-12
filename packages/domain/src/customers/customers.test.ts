/**
 * WHAT   Unit tests for the customer list contract, tag rules and the activity summary.
 * WHY    These pure functions are shared by the portal and the mock server; a bug here breaks both.
 * TOPIC  Unit testing pure functions with Vitest; type-level checks with `expectTypeOf`.
 */
import { describe, expect, expectTypeOf, it } from 'vitest';
import { makeCustomerId } from '../core/brand.ts';
import type { CustomerEvent } from '../entities/customer.ts';
import { summarizeActivity } from './activity.ts';
import {
  CustomerCursorQuerySchema,
  CustomerPageQuerySchema,
  CustomerPatchSchema,
  formatSort,
  isCustomerSort,
  parseSort,
  type CustomerSort,
} from './list-query.ts';
import { mergeTags, normalizeTag, parseTagInput, removeTag } from './tags.ts';

describe('sort strings', () => {
  it('parses and formats both directions', () => {
    expect(parseSort('-lifetimeValue')).toEqual({ field: 'lifetimeValue', direction: 'desc' });
    expect(parseSort('name')).toEqual({ field: 'name', direction: 'asc' });
    expect(formatSort('name', 'desc')).toBe('-name');
    expect(formatSort('id', 'asc')).toBe('id');
  });

  it('rejects unknown fields', () => {
    expect(isCustomerSort('-name')).toBe(true);
    expect(isCustomerSort('email')).toBe(false);
    expect(isCustomerSort('--name')).toBe(false);
    expect(isCustomerSort(42)).toBe(false);
  });

  it('builds the sort type from a template literal', () => {
    expectTypeOf<'-lastSeenAt'>().toExtend<CustomerSort>();
    expectTypeOf<'-email'>().not.toExtend<CustomerSort>();
  });
});

describe('query schemas', () => {
  it('fills defaults and coerces query-string numbers', () => {
    const parsed = CustomerPageQuerySchema.parse({ page: '3', pageSize: '25', tier: 'gold' });
    expect(parsed).toEqual({ search: '', city: '', tier: 'gold', sort: 'id', page: 3, pageSize: 25 });
  });

  it('rejects page sizes outside the allowed list and bad sorts', () => {
    expect(CustomerPageQuerySchema.safeParse({ pageSize: '33' }).success).toBe(false);
    expect(CustomerPageQuerySchema.safeParse({ sort: 'email' }).success).toBe(false);
    expect(CustomerPageQuerySchema.safeParse({ page: '0' }).success).toBe(false);
  });

  it('caps the cursor limit', () => {
    expect(CustomerCursorQuerySchema.parse({}).limit).toBe(100);
    expect(CustomerCursorQuerySchema.safeParse({ limit: '501' }).success).toBe(false);
  });

  it('needs tags or consent in a patch', () => {
    expect(CustomerPatchSchema.safeParse({}).success).toBe(false);
    expect(CustomerPatchSchema.safeParse({ consent: { sms: true } }).success).toBe(true);
    expect(CustomerPatchSchema.safeParse({ tags: ['Not Valid'] }).success).toBe(false);
  });
});

describe('tags', () => {
  it('normalises free text', () => {
    expect(normalizeTag('  High Value! ')).toBe('high-value');
    expect(normalizeTag('--a--b--')).toBe('a-b');
    expect(normalizeTag('!!!')).toBeNull();
  });

  it('parses comma lists without duplicates', () => {
    expect(parseTagInput('vip, High value, vip,  ,')).toEqual(['vip', 'high-value']);
  });

  it('merges and removes without changing the input', () => {
    const original = ['vip'];
    expect(mergeTags(original, ['new', 'vip'])).toEqual(['vip', 'new']);
    expect(removeTag(original, 'vip')).toEqual([]);
    expect(original).toEqual(['vip']);
  });
});

describe('summarizeActivity', () => {
  const event = (daysAgo: number, overrides: Partial<CustomerEvent> = {}): CustomerEvent => ({
    id: `evt_${String(daysAgo)}`,
    customerId: makeCustomerId('cus_000001'),
    type: 'page_view',
    channel: 'web',
    city: 'Dubai',
    occurredAt: new Date(Date.UTC(2026, 10, 30) - daysAgo * 86_400_000).toISOString(),
    properties: {},
    ...overrides,
  });

  it('buckets events by week from the newest event', () => {
    const activity = summarizeActivity(
      [
        event(0),
        event(1, { channel: 'email' }),
        event(8),
        event(20, { type: 'purchase', channel: 'store', properties: { amount: 120, currency: 'AED' } }),
        event(400),
      ],
      4,
    );
    expect(activity.weekly).toEqual([0, 1, 1, 2]);
    expect(activity.eventCount).toBe(5);
    expect(activity.byChannel).toEqual({ web: 3, mobile: 0, email: 1, store: 1 });
    expect(activity.purchaseCount).toBe(1);
    expect(activity.purchaseTotal).toBe(120);
  });

  it('handles no events', () => {
    const activity = summarizeActivity([], 3);
    expect(activity.weekly).toEqual([0, 0, 0]);
    expect(activity.weekEndingAt).toBeNull();
  });
});

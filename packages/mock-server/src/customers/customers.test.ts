/**
 * WHAT   Contract tests for the customer endpoints of the mock back end.
 * WHY    The portal trusts this contract (paging, filters, masking, permissions). Testing it here,
 *        with real `fetch` against MSW in Node, catches a broken endpoint before any UI test does.
 * TOPIC  Contract testing MSW handlers; parsing responses with the same zod schemas as the app.
 */
import {
  BulkTagResponseSchema,
  CustomerActivitySchema,
  CustomerCursorPageSchema,
  CustomerEventPageSchema,
  CustomerListPageSchema,
} from '@atlas/domain/customers';
import { CustomerSchema } from '@atlas/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cityAt, tierAt } from '../db/customers.ts';
import { createSession } from '../db/sessions.ts';
import { resetSettings } from '../db/settings.ts';
import { server } from '../node.ts';
import { decodeListCursor, encodeListCursor } from './cursor.ts';

const API = 'http://localhost/api';
const auth = (role: 'admin' | 'marketer' | 'analyst' | 'viewer') => ({
  authorization: `Bearer ${createSession(role).token}`,
});

async function getJson(path: string, role: 'admin' | 'marketer' | 'analyst' | 'viewer' = 'admin') {
  const res = await fetch(`${API}${path}`, { headers: auth(role) });
  return { status: res.status, body: (await res.json()) as unknown };
}

beforeAll(() => {
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
});
afterAll(() => {
  server.close();
});

describe('GET /api/customers (offset)', () => {
  it('returns a page with the total', async () => {
    const { status, body } = await getJson('/customers?page=2&pageSize=25');
    expect(status).toBe(200);
    const page = CustomerListPageSchema.parse(body);
    expect(page.total).toBe(100_000);
    expect(page.items).toHaveLength(25);
    expect(page.items[0]?.id).toBe('cus_000026');
  });

  it('filters by city and tier using the cheap fields', async () => {
    const page = CustomerListPageSchema.parse((await getJson('/customers?city=Doha&tier=gold&pageSize=25')).body);
    expect(page.total).toBeGreaterThan(0);
    expect(page.total).toBeLessThan(100_000);
    for (const customer of page.items) {
      expect(customer.city).toBe('Doha');
      expect(customer.tier).toBe('gold');
    }
  });

  it('searches by id prefix without building the name index', async () => {
    const page = CustomerListPageSchema.parse((await getJson('/customers?search=cus_00001&pageSize=25')).body);
    // cus_000010 .. cus_000019 = 10 customers.
    expect(page.total).toBe(10);
  });

  it('rejects bad input with 400', async () => {
    expect((await getJson('/customers?pageSize=7')).status).toBe(400);
    expect((await getJson('/customers?sort=email')).status).toBe(400);
    expect((await getJson('/customers?tier=diamond')).status).toBe(400);
  });

  it('masks PII for roles without pii:read', async () => {
    const masked = CustomerListPageSchema.parse((await getJson('/customers?pageSize=25', 'marketer')).body);
    expect(masked.items[0]?.email).toMatch(/\*\*\*@/);
    const clear = CustomerListPageSchema.parse((await getJson('/customers?pageSize=25', 'analyst')).body);
    expect(clear.items[0]?.email).not.toMatch(/\*\*\*/);
  });
});

describe('GET /api/customers (cursor)', () => {
  it('pages forward with an opaque cursor and stops at the end', async () => {
    const first = CustomerCursorPageSchema.parse((await getJson('/customers?limit=50&tier=platinum')).body);
    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).not.toBeNull();
    const second = CustomerCursorPageSchema.parse(
      (await getJson(`/customers?limit=50&tier=platinum&cursor=${first.nextCursor ?? ''}`)).body,
    );
    const firstIds = new Set(first.items.map((c) => c.id));
    expect(second.items.some((c) => firstIds.has(c.id))).toBe(false);

    const last = CustomerCursorPageSchema.parse(
      (await getJson(`/customers?limit=10&cursor=${encodeListCursor(99_995, 'id')}`)).body,
    );
    expect(last.items).toHaveLength(5);
    expect(last.nextCursor).toBeNull();
  });

  it('rejects a cursor made for another sort', async () => {
    const cursor = encodeListCursor(10, 'id');
    expect(decodeListCursor(cursor, '-id')).toBeNull();
    expect((await getJson(`/customers?limit=10&sort=-id&cursor=${cursor}`)).status).toBe(400);
  });

  it('sorts descending by id from the end', async () => {
    const page = CustomerCursorPageSchema.parse((await getJson('/customers?limit=2&sort=-id')).body);
    expect(page.items.map((c) => c.id)).toEqual(['cus_100000', 'cus_099999']);
  });
});

describe('customer detail, events and activity', () => {
  it('returns one customer, 404 for an unknown id', async () => {
    expect(CustomerSchema.parse((await getJson('/customers/cus_000042')).body).id).toBe('cus_000042');
    expect((await getJson('/customers/cus_999999')).status).toBe(404);
  });

  it('pages events newest first', async () => {
    const first = CustomerEventPageSchema.parse((await getJson('/customers/cus_000042/events?limit=3')).body);
    expect(first.items).toHaveLength(3);
    const [a, b] = first.items;
    expect(a && b && a.occurredAt >= b.occurredAt).toBe(true);
    expect(first.nextCursor).not.toBeNull();
  });

  it('summarises activity', async () => {
    const activity = CustomerActivitySchema.parse((await getJson('/customers/cus_000042/activity')).body);
    expect(activity.eventCount).toBeGreaterThanOrEqual(5);
    expect(activity.weekly.reduce((sum, n) => sum + n, 0)).toBeLessThanOrEqual(activity.eventCount);
  });
});

describe('writes', () => {
  it('merges consent key by key and needs customers:write', async () => {
    const res = await fetch(`${API}/customers/cus_000077`, {
      method: 'PATCH',
      headers: auth('marketer'),
      body: JSON.stringify({ consent: { sms: true } }),
    });
    expect(res.status).toBe(200);
    const customer = CustomerSchema.parse(await res.json());
    expect(customer.consent.sms).toBe(true);

    const forbidden = await fetch(`${API}/customers/cus_000077`, {
      method: 'PATCH',
      headers: auth('viewer'),
      body: JSON.stringify({ consent: { sms: false } }),
    });
    expect(forbidden.status).toBe(403);
  });

  it('bulk-tags many customers and reports unknown ids', async () => {
    const res = await fetch(`${API}/customers/bulk-tag`, {
      method: 'POST',
      headers: auth('admin'),
      body: JSON.stringify({ ids: ['cus_000101', 'cus_000102', 'cus_999999'], tags: ['spring-sale'] }),
    });
    const result = BulkTagResponseSchema.parse(await res.json());
    expect(result).toEqual({ updated: 2, notFound: ['cus_999999'] });
    const customer = CustomerSchema.parse((await getJson('/customers/cus_000101')).body);
    expect(customer.tags).toContain('spring-sale');
  });
});

describe('name search and sort (builds the lazy index once)', () => {
  it('finds customers by name and sorts by lifetime value', { timeout: 30_000 }, async () => {
    const byValue = CustomerListPageSchema.parse((await getJson('/customers?sort=-lifetimeValue&pageSize=25')).body);
    const values = byValue.items.map((c) => c.lifetimeValue);
    expect(values).toEqual([...values].sort((a, b) => b - a));

    const found = CustomerListPageSchema.parse((await getJson('/customers?search=aisha&pageSize=25')).body);
    expect(found.total).toBeGreaterThan(0);
    for (const customer of found.items) {
      expect(`${customer.firstName} ${customer.lastName}`.toLowerCase()).toContain('aisha');
    }
    // The cheap filter helpers and the generated data agree.
    const first = found.items[0];
    if (first) {
      const index = Number(first.id.slice(4)) - 1;
      expect(cityAt(index).city).toBe(first.city);
      expect(tierAt(index)).toBe(first.tier);
    }
  });
});

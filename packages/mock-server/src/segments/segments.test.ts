/**
 * WHAT   Contract tests for the segments mock: CRUD, validation, permissions, the 409 version
 *        check, the estimate and the field catalog.
 * WHY    The portal and the co-pilot rely on this contract; if it changes, these tests say so.
 * TOPIC  Testing MSW handlers in Node with real `fetch`.
 * HOW    A private `setupServer` with ONLY the segment handlers (plus session), so this file
 *        does not depend on other features' mocks. Latency is off; state is reset after each test.
 */
import { SEGMENT_FIELDS, SegmentSchema, TAGS_FOR_SEGMENTS, findField, type SegmentGroup } from '@atlas/domain/segments';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CUSTOMER_COUNT } from '../db/customers.ts';
import { CITIES, TAGS } from '../db/seed.ts';
import { createSession } from '../db/sessions.ts';
import { resetSettings } from '../db/settings.ts';
import { estimateAudience, SCAN_SIZE } from './estimate.ts';
import { handlers } from './handlers.ts';
import { resetSegments } from './store.ts';

const API = 'http://localhost/api';
const server = setupServer(...handlers);

const auth = (role: 'admin' | 'marketer' | 'viewer') => ({
  authorization: `Bearer ${createSession(role).token}`,
  'content-type': 'application/json',
});

const root: SegmentGroup = {
  kind: 'group',
  id: 'r',
  op: 'and',
  not: false,
  children: [{ kind: 'condition', id: 'c', fieldType: 'enum', field: 'tier', operator: 'in', value: ['platinum'] }],
};
const draft = { name: 'Platinum', description: '', status: 'draft', schedule: { kind: 'manual' }, root };

beforeAll(() => {
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  resetSegments();
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
});
afterAll(() => {
  server.close();
});

describe('catalog', () => {
  it('serves the field catalog', async () => {
    const res = await fetch(`${API}/segment-fields`, { headers: auth('viewer') });
    const body = (await res.json()) as { fields: unknown[] };
    expect(body.fields).toHaveLength(SEGMENT_FIELDS.length);
  });

  it('lists the same cities and tags as the seeded data', () => {
    const cityValues = findField('city')?.options?.map((option) => option.value);
    expect(cityValues).toEqual(CITIES.map((c) => c.city));
    expect([...TAGS_FOR_SEGMENTS]).toEqual([...TAGS]);
  });
});

describe('CRUD with versions', () => {
  it('lists seeded segments with summaries', async () => {
    const res = await fetch(`${API}/segments?q=gold`, { headers: auth('viewer') });
    const body = (await res.json()) as { items: { name: string; summary: { en: string }; conditionCount: number }[] };
    expect(body.items.map((s) => s.name)).toEqual(['Gold shoppers in the Emirates']);
    expect(body.items[0]?.summary.en).toContain('City is any of Dubai, Abu Dhabi');
    expect(body.items[0]?.conditionCount).toBe(2);
  });

  it('creates, updates with the right version, and refuses a stale version with 409', async () => {
    const created = await fetch(`${API}/segments`, {
      method: 'POST',
      headers: auth('marketer'),
      body: JSON.stringify(draft),
    });
    expect(created.status).toBe(201);
    const segment = SegmentSchema.parse(await created.json());
    expect(segment.version).toBe(1);
    expect(segment.owner).toBe('Majid Marketer');

    const ok = await fetch(`${API}/segments/${segment.id}`, {
      method: 'PUT',
      headers: auth('marketer'),
      body: JSON.stringify({ ...draft, name: 'Platinum v2', version: 1 }),
    });
    expect(ok.status).toBe(200);
    expect(SegmentSchema.parse(await ok.json()).version).toBe(2);

    const stale = await fetch(`${API}/segments/${segment.id}`, {
      method: 'PUT',
      headers: auth('marketer'),
      body: JSON.stringify({ ...draft, name: 'Old tab', version: 1 }),
    });
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { code: string }).code).toBe('version_conflict');
  });

  it('simulates a teammate edit that bumps the version', async () => {
    const res = await fetch(`${API}/segments/seg_1/simulate-edit`, { method: 'POST', headers: auth('marketer') });
    const segment = SegmentSchema.parse(await res.json());
    expect(segment.version).toBe(4);
    expect(segment.root.op).toBe('or');
  });

  it('rejects invalid trees with 422 and viewers with 403', async () => {
    const empty = { ...draft, root: { ...root, children: [] } };
    const invalid = await fetch(`${API}/segments`, {
      method: 'POST',
      headers: auth('marketer'),
      body: JSON.stringify(empty),
    });
    expect(invalid.status).toBe(422);
    expect(((await invalid.json()) as { code: string }).code).toBe('segment_emptyGroup');

    const forbidden = await fetch(`${API}/segments`, {
      method: 'POST',
      headers: auth('viewer'),
      body: JSON.stringify(draft),
    });
    expect(forbidden.status).toBe(403);
  });

  it('deletes and then answers 404', async () => {
    const del = await fetch(`${API}/segments/seg_2`, { method: 'DELETE', headers: auth('admin') });
    expect(del.status).toBe(204);
    const again = await fetch(`${API}/segments/seg_2`, { headers: auth('admin') });
    expect(again.status).toBe(404);
  });
});

describe('estimate', () => {
  it('scales a sample count up to the whole customer base', async () => {
    const res = await fetch(`${API}/segments/estimate`, {
      method: 'POST',
      headers: auth('viewer'),
      body: JSON.stringify({ root, sampleLimit: 5 }),
    });
    const body = (await res.json()) as { count: number; scanned: number; matchedInScan: number; sample: unknown[] };
    expect(body.scanned).toBe(SCAN_SIZE);
    expect(body.count).toBe(Math.round((body.matchedInScan / SCAN_SIZE) * CUSTOMER_COUNT));
    // Platinum is about 5% of customers in the seed.
    expect(body.count).toBeGreaterThan(2_000);
    expect(body.count).toBeLessThan(9_000);
    expect(body.sample.length).toBeLessThanOrEqual(5);
  });

  it('is deterministic and supports event rules', () => {
    const events: SegmentGroup = {
      ...root,
      children: [
        {
          kind: 'condition',
          id: 'e',
          fieldType: 'event',
          field: 'event.purchase',
          operator: 'atLeast',
          value: 1,
          withinDays: 120,
        },
      ],
    };
    const first = estimateAudience(events, 0);
    expect(estimateAudience(events, 0)).toEqual(first);
    expect(first.matchedInScan).toBeGreaterThan(0);
  });
});

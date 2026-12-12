/**
 * WHAT   Contract tests for the identity graph endpoints and the lazy graph store.
 * WHY    The explorer trusts this API. These tests pin the shapes (parsed with the shared
 *        schemas), the permissions, PII masking, and that merge/split are stored and undoable.
 * TOPIC  Testing MSW handlers in Node with real fetch; schema-checked contracts.
 * HOW    Requests go through the real handlers; every response is parsed with the zod schema
 *        the app uses. The graph store is reset after each test, because merge and split write.
 * TRADE-OFF  Contract tests check shapes and rules, not timing or latency.
 * SAY IT "The mock and the app share one schema, so the contract test catches drift on both sides."
 * SEE    ./handlers.ts, ./graph-store.ts, packages/domain/src/identity-graph/schema.ts
 */
import {
  GraphSampleSchema,
  MergeResponseSchema,
  NeighborsResponseSchema,
  NeighbourhoodResponseSchema,
  SplitResponseSchema,
} from '@atlas/domain/identity-graph';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../db/sessions.ts';
import { resetSettings } from '../db/settings.ts';
import { server } from '../node.ts';
import { edgesOf, getNode, personIdAt, resetIdentityGraph } from './graph-store.ts';

const API = 'http://localhost/api';

beforeAll(() => {
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  resetIdentityGraph();
});
afterAll(() => {
  server.close();
});

function call(path: string, role: 'admin' | 'marketer' | 'analyst' | 'viewer', init: RequestInit = {}) {
  const { token } = createSession(role);
  return fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${token}` } });
}

/** Finds two customers that share a home tablet, by scanning the first few households. */
function findHousehold(): { a: string; b: string; tablet: string } {
  for (let index = 0; index < 300; index++) {
    const shared = edgesOf(personIdAt(index)).find((e) => e.identifierId.startsWith('idn_home_'));
    if (!shared) continue;
    const others = edgesOf(shared.identifierId).filter((e) => e.personId !== personIdAt(index));
    const other = others[0];
    if (other) return { a: personIdAt(index), b: other.personId, tablet: shared.identifierId };
  }
  throw new Error('no household in the first 300 customers');
}

describe('graph store', () => {
  it('generates the same graph every time, and edges agree from both ends', () => {
    const person = personIdAt(5);
    expect(edgesOf(person)).toEqual(edgesOf(person));
    for (const e of edgesOf(person)) {
      expect(edgesOf(e.identifierId).map((x) => x.id)).toContain(e.id);
      expect(getNode(e.identifierId)).not.toBeNull();
    }
  });
});

describe('GET /api/identity/:customerId', () => {
  it('returns a BFS neighbourhood that parses with the shared schema', async () => {
    const res = await call('/identity/cus_000001?depth=4', 'analyst');
    expect(res.status).toBe(200);
    const body = NeighbourhoodResponseSchema.parse(await res.json());
    expect(body.rootId).toBe('idn_person_000001');
    expect(body.depth).toBe(4);
    expect(body.graph.nodes.length).toBeLessThanOrEqual(200);
    const ids = new Set(body.graph.nodes.map((n) => n.id));
    for (const e of body.graph.edges) {
      expect(ids.has(e.personId) && ids.has(e.identifierId)).toBe(true);
    }
  });

  it('clamps the depth and answers 404 for unknown customers', async () => {
    const body = NeighbourhoodResponseSchema.parse(
      await (await call('/identity/cus_000001?depth=99', 'analyst')).json(),
    );
    expect(body.depth).toBe(6);
    expect((await call('/identity/cus_999999', 'analyst')).status).toBe(404);
  });

  it('masks emails for roles without pii:read and refuses roles without identity:read', async () => {
    const masked = NeighbourhoodResponseSchema.parse(
      await (await call('/identity/cus_000001?depth=1', 'marketer')).json(),
    );
    const email = masked.graph.nodes.find((n) => n.kind === 'identifier' && n.identifierType === 'email');
    expect(email?.kind === 'identifier' && email.value).toMatch(/\*\*\*@/);
    expect((await call('/identity/cus_000001', 'viewer')).status).toBe(403);
  });
});

describe('GET /api/identity/node/:id/neighbors', () => {
  it('returns the node and its direct neighbours', async () => {
    const { tablet } = findHousehold();
    const res = await call(`/identity/node/${tablet}/neighbors`, 'analyst');
    const body = NeighborsResponseSchema.parse(await res.json());
    expect(body.graph.nodes.filter((n) => n.kind === 'person').length).toBeGreaterThanOrEqual(2);
    expect((await call('/identity/node/idn_nope/neighbors', 'analyst')).status).toBe(404);
  });
});

describe('merge and split', () => {
  it('needs identity:write', async () => {
    const { a, b } = findHousehold();
    const res = await call('/identity/merge', 'marketer', {
      method: 'POST',
      body: JSON.stringify({ keepId: a, mergeId: b }),
    });
    expect(res.status).toBe(403);
  });

  it('merges, stores the result, and a split with the old person undoes it', async () => {
    const { a, b } = findHousehold();
    const before = edgesOf(b).length;
    const mergeRes = await call('/identity/merge', 'admin', {
      method: 'POST',
      body: JSON.stringify({ keepId: a, mergeId: b }),
    });
    expect(mergeRes.status).toBe(200);
    const merge = MergeResponseSchema.parse(await mergeRes.json());
    expect(getNode(b)).toBeNull();
    expect(merge.shared.length).toBeGreaterThanOrEqual(1); // the shared tablet

    const target = merge.patch.removeNodes.find((n) => n.id === b);
    expect(target?.kind).toBe('person');
    const splitRes = await call('/identity/split', 'admin', {
      method: 'POST',
      body: JSON.stringify({ personId: a, move: merge.moved, keepShared: merge.shared, target }),
    });
    expect(splitRes.status).toBe(200);
    SplitResponseSchema.parse(await splitRes.json());
    expect(getNode(b)).not.toBeNull();
    expect(edgesOf(b)).toHaveLength(before);
  });

  it('creates a new profile on split and explains refusals', async () => {
    const person = personIdAt(0);
    const first = edgesOf(person)[0];
    if (!first) throw new Error('person without identifiers');
    const ok = await call('/identity/split', 'admin', {
      method: 'POST',
      body: JSON.stringify({ personId: person, move: [first.identifierId] }),
    });
    const body = SplitResponseSchema.parse(await ok.json());
    expect(body.target.id).toMatch(/^idn_person_new_/);
    expect(body.target.customerId).toBeNull();

    const again = await call('/identity/split', 'admin', {
      method: 'POST',
      body: JSON.stringify({ personId: person, move: [first.identifierId] }),
    });
    expect(again.status).toBe(422);
    expect(await again.json()).toMatchObject({ code: 'not-linked' });
    const bad = await call('/identity/merge', 'admin', { method: 'POST', body: '{}' });
    expect(bad.status).toBe(400);
  });
});

describe('GET /api/identity/sample', () => {
  it('returns a compact graph of the requested size with valid link indexes', async () => {
    const res = await call('/identity/sample?size=500', 'analyst');
    const sample = GraphSampleSchema.parse(await res.json());
    expect(sample.nodes.length).toBeLessThanOrEqual(500);
    expect(sample.nodes.length).toBeGreaterThan(450);
    for (const [s, t] of sample.links) {
      expect(sample.nodes[s]?.type).toBe('person');
      expect(sample.nodes[t]?.type).not.toBe('person');
    }
  });
});

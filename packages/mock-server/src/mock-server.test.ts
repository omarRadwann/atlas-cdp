/**
 * WHAT   Contract tests for the mock back end: data generation, sessions, flags, permissions,
 *        PII masking and the WebSocket protocol.
 * WHY    The mock IS the back end for the hosted site. If its contract breaks, every feature breaks.
 * TOPIC  Testing MSW handlers in Node with real fetch and the global WebSocket.
 */
import { ServerMessageSchema, type ServerMessage } from '@atlas/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CUSTOMER_COUNT, getCustomer, getCustomerById, getCustomerEvents } from './db/customers.ts';
import { createSession } from './db/sessions.ts';
import { resetSettings, updateSettings } from './db/settings.ts';
import { resetFlags } from './flags/store.ts';
import { maskCustomer } from './middleware/pii.ts';
import { server } from './node.ts';
import { connectionCount, disconnectAll } from './realtime/simulator.ts';

const API = 'http://localhost/api';

beforeAll(() => {
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  resetFlags();
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
});
afterAll(() => {
  server.close();
});

describe('seeded customers', () => {
  it('are deterministic and lazily generated from the index', () => {
    const a = getCustomer(42);
    const b = getCustomer(42);
    expect(a).toEqual(b);
    expect(a?.id).toBe('cus_000043');
    expect(getCustomer(CUSTOMER_COUNT)).toBeNull();
    expect(getCustomerById('cus_000043')).toEqual(a);
    expect(a?.identifiers.length).toBeGreaterThanOrEqual(2);
    expect(a?.identifiers.length).toBeLessThanOrEqual(6);
    expect(getCustomerEvents('cus_000043').length).toBeGreaterThanOrEqual(5);
  });

  it('masks PII for roles without pii:read', () => {
    const customer = getCustomer(1);
    if (!customer) throw new Error('missing');
    const masked = maskCustomer(customer, createSession('marketer'));
    expect(masked.email).toMatch(/\*\*\*@/);
    expect(maskCustomer(customer, createSession('analyst')).email).toBe(customer.email);
  });
});

describe('session and flags endpoints', () => {
  it('signs in and reads the session back', async () => {
    const res = await fetch(`${API}/session`, { method: 'POST', body: JSON.stringify({ role: 'analyst' }) });
    expect(res.status).toBe(201);
    const session = (await res.json()) as { token: string; permissions: string[] };
    expect(session.permissions).toContain('pii:read');
    const me = await fetch(`${API}/session`, { headers: { authorization: `Bearer ${session.token}` } });
    expect(me.status).toBe(200);
  });

  it('rejects a bad body with 400 and an unknown flag with 404', async () => {
    expect((await fetch(`${API}/session`, { method: 'POST', body: '{}' })).status).toBe(400);
    const { token } = createSession('admin');
    const res = await fetch(`${API}/flags/nope`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ enabled: true }),
    });
    expect(res.status).toBe(404);
  });

  it('enforces permissions with 403', async () => {
    const { token } = createSession('viewer');
    const res = await fetch(`${API}/flags/copilot`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ enabled: false }),
    });
    expect(res.status).toBe(403);
  });

  it('injects failures from the error rate setting', async () => {
    updateSettings({ errorRate: 1 });
    expect((await fetch(`${API}/flags`)).status).toBe(500);
  });
});

describe('WebSocket /ws/events', () => {
  it('sends a welcome, a snapshot and numbered events', async () => {
    updateSettings({ eventRate: 200 });
    const socket = new WebSocket('ws://localhost/ws/events');
    const messages: ServerMessage[] = [];
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'subscribe', topics: ['events'] }));
        socket.send(JSON.stringify({ type: 'snapshot', topic: 'events' }));
      };
      socket.onmessage = (event: MessageEvent) => {
        messages.push(ServerMessageSchema.parse(JSON.parse(String(event.data))));
        if (messages.filter((m) => m.type === 'event').length >= 5) resolve();
      };
      socket.onerror = () => {
        reject(new Error('socket error'));
      };
    });
    socket.close();
    expect(messages[0]?.type).toBe('welcome');
    expect(messages.some((m) => m.type === 'snapshot')).toBe(true);
    const seqs = messages.flatMap((m) => (m.type === 'event' ? [m.seq] : []));
    expect(seqs).toEqual(seqs.map((_, i) => (seqs[0] ?? 0) + i));
  });

  it('forgets a socket that closed before its connection was set up (Strict Mode mount -> unmount -> mount)', async () => {
    // React Strict Mode in development opens a socket, closes it at once, and opens a second one.
    const early = new WebSocket('ws://localhost/ws/events');
    early.close();
    const live = new WebSocket('ws://localhost/ws/events');
    await new Promise<void>((resolve) => {
      live.onopen = () => {
        resolve();
      };
    });
    // Let the early socket's close and any late "connection" event run.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(connectionCount()).toBe(1);
    const closed = new Promise<CloseEvent>((resolve) => {
      live.onclose = resolve;
    });
    expect(disconnectAll()).toBe(1);
    expect((await closed).code).toBe(4000);
    expect(connectionCount()).toBe(0);
  });
});

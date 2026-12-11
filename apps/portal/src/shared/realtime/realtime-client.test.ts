/**
 * WHAT   Tests for WebSocketRealtimeClient with a fake socket and fake timers.
 * WHY    Reconnects, heartbeats and gaps depend on time and on the network; fakes make them
 *        deterministic and fast.
 * TOPIC  Testing sockets: test doubles, `vi.useFakeTimers`, state machines.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backoffDelay, transition } from './connection-machine.ts';
import { WebSocketRealtimeClient, type SocketLike } from './realtime-client.ts';

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: unknown[] = [];
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.serverClose();
  }
  // --- test helpers ---
  serverOpen(): void {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }
  serverClose(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.(new CloseEvent('close'));
  }
  serverSend(message: object): void {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }));
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const client = new WebSocketRealtimeClient({
    url: 'ws://test/ws/events',
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
    random: () => 0.5,
    backoff: { baseMs: 100, maxMs: 1000 },
    heartbeat: { intervalMs: 1000, timeoutMs: 300 },
  });
  const last = () => {
    const socket = sockets.at(-1);
    if (!socket) throw new Error('no socket');
    return socket;
  };
  return { client, sockets, last };
}

describe('connection machine', () => {
  it('allows only listed transitions', () => {
    expect(transition('idle', 'CONNECT')).toBe('connecting');
    expect(transition('open', 'LOST')).toBe('reconnecting');
    expect(transition('idle', 'LOST')).toBe('idle');
    expect(transition('closed', 'RETRY')).toBe('closed');
  });
  it('backs off exponentially with jitter and a cap', () => {
    const opts = { baseMs: 100, maxMs: 1000, random: () => 1 };
    expect(backoffDelay(0, opts)).toBe(100);
    expect(backoffDelay(2, opts)).toBe(400);
    expect(backoffDelay(10, opts)).toBe(1000);
    expect(backoffDelay(2, { ...opts, random: () => 0 })).toBe(200);
  });
});

describe('WebSocketRealtimeClient', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('connects, subscribes and asks for a snapshot', () => {
    const { client, last } = setup();
    const statuses: string[] = [];
    client.onStatusChange((s) => statuses.push(s));
    client.subscribe('events', { onEvent: () => undefined });
    client.connect();
    last().serverOpen();
    expect(statuses).toEqual(['connecting', 'open']);
    expect(last().sent).toEqual([
      { type: 'subscribe', topics: ['events'] },
      { type: 'snapshot', topic: 'events' },
    ]);
  });

  it('delivers events, drops duplicates and resyncs after a gap', () => {
    const { client, last } = setup();
    const seen: number[] = [];
    client.connect();
    last().serverOpen();
    client.subscribe('events', { onEvent: (e) => seen.push(e.seq) });
    const event = (seq: number) => ({ type: 'event', topic: 'events', seq, sentAt: 0, payload: {} });
    last().serverSend(event(1));
    last().serverSend(event(2));
    last().serverSend(event(2)); // duplicate
    last().serverSend(event(5)); // gap: 3 and 4 lost
    expect(seen).toEqual([1, 2, 5]);
    expect(client.getStats().gaps).toBe(1);
    expect(last().sent.at(-1)).toEqual({ type: 'snapshot', topic: 'events' });
  });

  it('passes snapshots to listeners and continues from their seq', () => {
    const { client, last } = setup();
    const snapshots: unknown[] = [];
    const seen: number[] = [];
    client.connect();
    last().serverOpen();
    client.subscribe('events', { onEvent: (e) => seen.push(e.seq), onSnapshot: (s) => snapshots.push(s.data) });
    last().serverSend({ type: 'snapshot', topic: 'events', seq: 10, data: { total: 10 } });
    last().serverSend({ type: 'event', topic: 'events', seq: 11, sentAt: 0, payload: {} });
    expect(snapshots).toEqual([{ total: 10 }]);
    expect(seen).toEqual([11]);
    expect(client.getStats().gaps).toBe(0);
  });

  it('reconnects with backoff after an unexpected close and re-subscribes', () => {
    const { client, sockets, last } = setup();
    client.subscribe('events', { onEvent: () => undefined });
    client.connect();
    last().serverOpen();
    last().serverClose();
    expect(client.getStatus()).toBe('reconnecting');
    vi.advanceTimersByTime(74); // backoffDelay(0) with random 0.5 = 75 ms
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);
    expect(client.getStatus()).toBe('connecting');
    last().serverOpen();
    expect(client.getStatus()).toBe('open');
    expect(client.getStats().reconnects).toBe(1);
    expect(last().sent).toContainEqual({ type: 'snapshot', topic: 'events' });
  });

  it('does not reconnect after disconnect()', () => {
    const { client, sockets, last } = setup();
    client.connect();
    last().serverOpen();
    client.disconnect();
    vi.advanceTimersByTime(10_000);
    expect(client.getStatus()).toBe('closed');
    expect(sockets).toHaveLength(1);
  });

  it('closes a silent connection when the heartbeat gets no pong', () => {
    const { client, last } = setup();
    client.connect();
    last().serverOpen();
    vi.advanceTimersByTime(1000); // ping sent
    expect(last().sent.at(-1)).toMatchObject({ type: 'ping' });
    vi.advanceTimersByTime(300); // no pong
    expect(client.getStatus()).toBe('reconnecting');
  });

  it('keeps the connection when pong arrives', () => {
    const { client, last } = setup();
    client.connect();
    last().serverOpen();
    vi.advanceTimersByTime(1000);
    last().serverSend({ type: 'pong', at: 1 });
    vi.advanceTimersByTime(300);
    expect(client.getStatus()).toBe('open');
  });
});

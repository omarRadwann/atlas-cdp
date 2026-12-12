/**
 * WHAT   Tests for the live pipeline and store: batching with fake timers, naive mode, holds
 *        (pause / hidden tab) with catch-up, bad payloads, and reconnect + resync through the
 *        REAL `WebSocketRealtimeClient` driven by a fake socket.
 * WHY    "One store update per frame" and "resync after a gap" are the promises of this
 *        feature. They are timing behaviour, so they need controlled time to test.
 * TOPIC  Testing async and sockets: fake timers (`vi.useFakeTimers`), test doubles
 *        (`FakeRealtimeClient`, a fake `SocketLike`), counting store notifications.
 * HOW    The pipeline takes its scheduler by injection; tests pass `timeoutScheduler` and
 *        advance fake time by one batch window. The resync test injects a fake socket into
 *        the real client and plays the server's side by hand.
 */
import type { CustomerEvent, ServerMessage } from '@atlas/domain';
import type { EventsSnapshot } from '@atlas/domain/live-dashboard';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocketRealtimeClient, type SocketLike } from '@/shared/realtime/realtime-client.ts';
import { timeoutScheduler } from '@/shared/realtime/schedulers.ts';
import { FakeRealtimeClient } from '@/shared/test/fake-realtime-client.ts';
import { createPerfMeter } from '@/shared/perf/perf-meter.ts';
import { BATCH_MAX_WAIT_MS, connectLivePipeline } from '../live-pipeline.ts';
import { selectCityCounts, selectFeed, selectRates } from '../selectors.ts';
import { createLiveStore, type LiveStore } from '../store.ts';

let counter = 0;
function makeEvent(overrides: Partial<CustomerEvent> = {}): CustomerEvent {
  counter++;
  return {
    id: `evt_${counter}`,
    customerId: 'cus_000001' as CustomerEvent['customerId'],
    type: 'page_view',
    channel: 'web',
    city: 'Dubai',
    occurredAt: new Date(Date.now()).toISOString(),
    properties: {},
    ...overrides,
  };
}

function snapshot(totalEvents: number, recent: CustomerEvent[] = []): EventsSnapshot {
  return { totalEvents, byChannel: { web: totalEvents }, byType: {}, recent };
}

/** Counts how many times the store notified subscribers (= renders it would cause). */
function countNotifications(store: LiveStore): { readonly count: number } {
  const box = { count: 0 };
  store.subscribe(() => {
    box.count++;
  });
  return box;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 1, 12, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('connectLivePipeline + store (batched mode)', () => {
  it('turns 100 messages into ONE store update after the batch window', () => {
    const realtime = new FakeRealtimeClient();
    const store = createLiveStore();
    const notified = countNotifications(store);
    const stop = connectLivePipeline({ realtime, store, scheduler: timeoutScheduler, isNaive: () => false });

    for (let i = 0; i < 100; i++) realtime.emit('events', makeEvent());
    expect(notified.count).toBe(0);
    expect(store.getState().data.received).toBe(0);

    vi.advanceTimersByTime(BATCH_MAX_WAIT_MS);
    expect(notified.count).toBe(1);
    const { data } = store.getState();
    expect(data.received).toBe(100);
    expect(data.batches).toBe(1);
    expect(data.lastBatchSize).toBe(100);
    expect(selectFeed(store.getState()).items).toHaveLength(100);
    stop();
  });

  it('naive mode updates the store once per message', () => {
    const realtime = new FakeRealtimeClient();
    const store = createLiveStore();
    const notified = countNotifications(store);
    const applied = vi.fn((update: () => void) => update());
    connectLivePipeline({ realtime, store, scheduler: timeoutScheduler, isNaive: () => true, applyNow: applied });

    for (let i = 0; i < 50; i++) realtime.emit('events', makeEvent());
    expect(notified.count).toBe(50);
    expect(applied).toHaveBeenCalledTimes(50);
    expect(store.getState().data.batches).toBe(50);
  });

  it('skips invalid payloads and counts them', () => {
    const realtime = new FakeRealtimeClient();
    const store = createLiveStore();
    connectLivePipeline({ realtime, store, scheduler: timeoutScheduler, isNaive: () => false });
    realtime.emit('events', { hello: 'world' });
    realtime.emit('events', makeEvent());
    vi.advanceTimersByTime(BATCH_MAX_WAIT_MS);
    expect(store.getState().data.invalid).toBe(1);
    expect(store.getState().data.received).toBe(1);
  });

  it('stops cleanly: no late flush after unsubscribe', () => {
    const realtime = new FakeRealtimeClient();
    const store = createLiveStore();
    const stop = connectLivePipeline({ realtime, store, scheduler: timeoutScheduler, isNaive: () => false });
    realtime.emit('events', makeEvent());
    stop();
    vi.advanceTimersByTime(1000);
    expect(store.getState().data.received).toBe(0);
    expect(realtime.listeners.get('events')?.size ?? 0).toBe(0);
  });
});

describe('store holds (pause and hidden tab)', () => {
  it('keeps collecting while held and catches up with one update', () => {
    const store = createLiveStore();
    const notified = countNotifications(store);
    store.getState().setHold('hidden', true);
    const before = notified.count;
    for (let i = 0; i < 5; i++) store.getState().addMany([{ ...makeEvent(), at: Date.now() }]);
    expect(notified.count).toBe(before); // nobody re-rendered
    expect(store.getState().data.received).toBe(5); // nothing was lost
    const version = store.getState().version;

    store.getState().setHold('hidden', false);
    expect(store.getState().version).toBe(version + 1);
    expect(store.getState().caughtUp).toBe(5);
  });

  it('stays held until every reason is released', () => {
    const store = createLiveStore();
    store.getState().setHold('user', true);
    store.getState().setHold('hidden', true);
    store.getState().setHold('hidden', false);
    expect(store.getState().holds.user).toBe(true);
    const version = store.getState().version;
    store.getState().addMany([{ ...makeEvent(), at: Date.now() }]);
    expect(store.getState().version).toBe(version);
  });

  it('feeds the selectors: rates, cities and per-second buckets', () => {
    const store = createLiveStore();
    const now = Date.now();
    // 20 events in each of the 10 seconds before "now".
    for (let s = 1; s <= 10; s++) {
      const at = now - s * 1000;
      store.getState().addMany(Array.from({ length: 20 }, () => ({ ...makeEvent({ city: 'Doha' }), at })));
    }
    expect(selectRates(store.getState()).current).toBe(20);
    expect(selectCityCounts(store.getState())).toEqual({ Doha: 200 });
    // A new object per call: React must see a change when the version moves.
    expect(selectCityCounts(store.getState())).not.toBe(selectCityCounts(store.getState()));
  });
});

/** A fake WebSocket: records what the client sends and lets the test act as the server. */
class FakeSocket implements SocketLike {
  readyState = 0;
  readonly sent: unknown[] = [];
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.readyState = 3;
    this.onclose?.(new CloseEvent('close'));
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }
  serverSends(message: ServerMessage): void {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }));
  }
}

describe('reconnect and resync through the real RealtimeClient', () => {
  it('requests a snapshot after a seq gap and after a reconnect, and the store adopts it', () => {
    const sockets: FakeSocket[] = [];
    const realtime = new WebSocketRealtimeClient({
      url: 'ws://test/ws/events',
      createSocket: () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket;
      },
      random: () => 0.5,
      backoff: { baseMs: 100, maxMs: 1000 },
    });
    const store = createLiveStore();
    connectLivePipeline({ realtime, store, scheduler: timeoutScheduler, isNaive: () => false });
    realtime.connect();
    const first = sockets[0];
    if (!first) throw new Error('no socket');
    first.open();
    expect(first.sent).toContainEqual({ type: 'snapshot', topic: 'events' });

    // Initial snapshot: not a resync.
    first.serverSends({ type: 'snapshot', topic: 'events', seq: 0, data: snapshot(10) });
    expect(store.getState().data.totalEvents).toBe(10);
    expect(store.getState().resyncs).toBe(0);

    // seq 1, 2 arrive; seq 3 is lost; seq 4 shows the gap.
    for (const seq of [1, 2, 4]) {
      first.serverSends({ type: 'event', topic: 'events', seq, sentAt: Date.now(), payload: makeEvent() });
    }
    const snapshotRequests = first.sent.filter((m) => (m as { type: string }).type === 'snapshot');
    expect(snapshotRequests).toHaveLength(2);
    expect(realtime.getStats().gaps).toBe(1);

    // The server answers with its truth (including the lost event).
    first.serverSends({ type: 'snapshot', topic: 'events', seq: 4, data: snapshot(14) });
    expect(store.getState().data.received).toBe(3); // pending batch flushed first
    expect(store.getState().data.totalEvents).toBe(14);
    expect(store.getState().resyncs).toBe(1);

    // One more live event, then the connection drops.
    first.serverSends({ type: 'event', topic: 'events', seq: 5, sentAt: Date.now(), payload: makeEvent() });
    vi.advanceTimersByTime(BATCH_MAX_WAIT_MS);
    first.close();
    expect(realtime.getStatus()).toBe('reconnecting');

    // Backoff passes, a new socket opens, the client re-subscribes and asks for a snapshot.
    vi.advanceTimersByTime(1000);
    const second = sockets[1];
    if (!second) throw new Error('no reconnect');
    second.open();
    expect(realtime.getStatus()).toBe('open');
    expect(second.sent).toContainEqual({ type: 'subscribe', topics: ['events'] });
    expect(second.sent).toContainEqual({ type: 'snapshot', topic: 'events' });

    second.serverSends({ type: 'snapshot', topic: 'events', seq: 0, data: snapshot(30) });
    expect(store.getState().data.totalEvents).toBe(30);
    expect(store.getState().resyncs).toBe(2);
    expect(store.getState().lastResyncAt).toBe(Date.now());
    expect(realtime.getStats().reconnects).toBe(1);
    realtime.disconnect();
  });

  it('does not count a second snapshot without live events in between as a resync', () => {
    const realtime = new FakeRealtimeClient();
    const store = createLiveStore();
    connectLivePipeline({ realtime, store, scheduler: timeoutScheduler, isNaive: () => false });
    // e.g. React Strict Mode subscribing twice in development.
    realtime.emitSnapshot('events', snapshot(5));
    realtime.emitSnapshot('events', snapshot(5));
    expect(store.getState().snapshots).toBe(2);
    expect(store.getState().resyncs).toBe(0);
  });
});

describe('createPerfMeter', () => {
  it('measures fps, long frames and renders per interval', () => {
    let time = 0;
    const frames: ((t: number) => void)[] = [];
    const meter = createPerfMeter({
      now: () => time,
      requestFrame: (cb) => frames.push(cb),
      cancelFrame: () => undefined,
    });
    meter.start();
    meter.read();
    const tick = (ms: number) => {
      time += ms;
      frames.shift()?.(time);
    };
    tick(0); // first frame only sets the baseline
    for (let i = 0; i < 9; i++) tick(100);
    tick(100);
    meter.countRender('feed');
    meter.countRender('feed');
    const reading = meter.read();
    expect(reading.intervalMs).toBe(1000);
    expect(reading.fps).toBe(10);
    expect(reading.longFrames).toBe(10);
    expect(reading.rendersPerSecond).toBe(2);
    expect(reading.rendersByWidget).toEqual({ feed: 2 });
    expect(meter.read().rendersPerSecond).toBe(0); // counters reset on read
  });
});

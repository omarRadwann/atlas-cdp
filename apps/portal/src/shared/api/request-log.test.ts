/**
 * WHAT   Tests for the RequestLog and the observers in FetchHttpClient and WebSocketRealtimeClient.
 * WHY    The log must record the right facts (path without base, status, abort, previews), stay
 *        bounded in memory, and never change how a request behaves.
 * TOPIC  Testing an external store; MSW in Node; fake timers for throttled notifications.
 */
import { server } from '@atlas/mock-server/node';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { WebSocketRealtimeClient, type SocketLike } from '../realtime/realtime-client.ts';
import { toApiError } from './api-exception.ts';
import { FetchHttpClient } from './http-client.ts';
import { boundedJson, RequestLog, WS_SOCKET_PATH, type HttpLogEntry } from './request-log.ts';

const BASE = 'http://localhost/api';

function onlyHttp(log: RequestLog): HttpLogEntry[] {
  return log.getSnapshot().filter((e): e is HttpLogEntry => e.kind === 'http');
}

describe('boundedJson', () => {
  it('writes normal JSON when it fits', () => {
    expect(boundedJson({ a: [1, 'x', null], b: true }, 100)).toBe('{"a":[1,"x",null],"b":true}');
  });
  it('stops early on big values', () => {
    const big = Array.from({ length: 100_000 }, (_, i) => ({ id: i }));
    const text = boundedJson(big, 50);
    expect(text.length).toBeLessThan(80);
    expect(text).toMatch(/… \(truncated\)$/);
  });
});

describe('RequestLog with FetchHttpClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('records a successful request with path, query, status and previews', async () => {
    server.use(http.get('*/api/things', () => HttpResponse.json({ items: [1, 2] })));
    const log = new RequestLog({ getPage: () => '/customers' });
    const client = new FetchHttpClient({ baseUrl: BASE, observer: log.httpObserver });
    const result = await client.get('/things', z.object({ items: z.array(z.number()) }), { query: { page: 2 } });
    expect(result.items).toEqual([1, 2]);
    const [entry] = onlyHttp(log);
    expect(entry).toMatchObject({
      method: 'GET',
      path: '/things',
      query: 'page=2',
      queryKeys: ['page'],
      status: 200,
      ok: true,
      aborted: false,
      outcome: 'ok',
      responsePreview: '{"items":[1,2]}',
      page: '/customers',
    });
    expect(entry?.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('records body keys, the request preview and an HTTP error', async () => {
    server.use(
      http.patch('*/api/things/:id', () =>
        HttpResponse.json({ code: 'conflict', message: 'Changed' }, { status: 409 }),
      ),
    );
    const log = new RequestLog();
    const client = new FetchHttpClient({ baseUrl: BASE, observer: log.httpObserver });
    const error = await client.patch('things/7', { consent: { sms: true } }, z.unknown()).catch(toApiError);
    expect(error).toMatchObject({ kind: 'http', status: 409 });
    expect(onlyHttp(log)[0]).toMatchObject({
      path: '/things/7',
      bodyKeys: ['consent'],
      requestPreview: '{"consent":{"sms":true}}',
      status: 409,
      ok: false,
      outcome: 'http-error',
      errorCode: 'conflict',
    });
  });

  it('marks cancelled requests as aborted', async () => {
    server.use(
      http.get('*/api/slow', async () => {
        await delay(200);
        return HttpResponse.json({});
      }),
    );
    const log = new RequestLog();
    const client = new FetchHttpClient({ baseUrl: BASE, observer: log.httpObserver });
    const controller = new AbortController();
    const promise = client.get('/slow', z.unknown(), { signal: controller.signal }).catch(toApiError);
    expect(onlyHttp(log)[0]?.outcome).toBe('pending');
    controller.abort();
    expect(await promise).toMatchObject({ kind: 'aborted' });
    expect(onlyHttp(log)[0]).toMatchObject({ aborted: true, outcome: 'aborted', status: null });
  });

  it('a throwing observer does not break the request', async () => {
    server.use(http.get('*/api/ok', () => HttpResponse.json(1)));
    const client = new FetchHttpClient({
      baseUrl: BASE,
      observer: {
        onRequestStart: () => {
          throw new Error('boom');
        },
        onRequestEnd: () => {
          throw new Error('boom');
        },
      },
    });
    await expect(client.get('/ok', z.number())).resolves.toBe(1);
  });

  it('keeps only the newest entries (ring buffer) and returns a stable snapshot', () => {
    const log = new RequestLog({ capacity: 3 });
    for (let id = 1; id <= 5; id++) {
      log.httpObserver.onRequestStart({
        id,
        method: 'GET',
        path: `/n/${id}`,
        query: '',
        body: undefined,
        bodyValue: undefined,
        startedAt: id,
      });
    }
    const first = log.getSnapshot();
    expect(first.map((e) => (e.kind === 'http' ? e.path : ''))).toEqual(['/n/5', '/n/4', '/n/3']);
    expect(log.getSnapshot()).toBe(first); // same array until something changes
    log.clear();
    expect(log.getSnapshot()).toEqual([]);
  });

  it('notifies at once, then at most once per window', () => {
    vi.useFakeTimers();
    const log = new RequestLog({ notifyEveryMs: 100 });
    const listener = vi.fn();
    log.subscribe(listener);
    const start = (id: number) => {
      log.httpObserver.onRequestStart({
        id,
        method: 'GET',
        path: '/x',
        query: '',
        body: undefined,
        bodyValue: undefined,
        startedAt: 0,
      });
    };
    start(1);
    expect(listener).toHaveBeenCalledTimes(1);
    start(2);
    start(3);
    expect(listener).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(100);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

class FakeSocket implements SocketLike {
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  send(): void {}
  close(): void {
    this.readyState = 3;
    this.onclose?.(new CloseEvent('close'));
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }
  receive(message: object): void {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }));
  }
}

describe('RequestLog with WebSocketRealtimeClient', () => {
  it('logs control messages and status, but only counts events and ping/pong', () => {
    const log = new RequestLog();
    let socket: FakeSocket | null = null;
    const client = new WebSocketRealtimeClient({
      url: 'ws://test/ws/events',
      observer: log.realtimeObserver,
      createSocket: () => {
        socket = new FakeSocket();
        return socket;
      },
    });
    client.connect();
    const s = socket as FakeSocket | null;
    if (!s) throw new Error('no socket');
    s.open();
    client.subscribe('events', { onEvent: () => undefined });
    s.receive({ type: 'welcome', connectionId: 'c1' });
    for (let seq = 1; seq <= 500; seq++)
      s.receive({ type: 'event', topic: 'events', seq, sentAt: 0, payload: { seq } });
    s.receive({ type: 'event', topic: 'events', seq: 503, sentAt: 0, payload: {} }); // gap
    s.receive({ type: 'pong', at: 1 });

    const entries = log.getSnapshot();
    const summary = entries.map((e) => (e.kind === 'ws' ? `${e.direction}:${e.type}` : 'http')).reverse();
    expect(summary).toEqual([
      'status:connecting',
      'status:open',
      'out:subscribe',
      'out:snapshot',
      'in:welcome',
      'in:gap',
      'out:snapshot',
    ]);
    expect(entries.find((e) => e.kind === 'ws' && e.type === 'open')).toMatchObject({ path: WS_SOCKET_PATH });
    const counters = log.getWsCounters();
    expect(counters.topics).toEqual([expect.objectContaining({ topic: 'events', count: 501, lastSeq: 503 })]);
    expect(counters.pongs).toBe(1);
    client.disconnect();
  });
});

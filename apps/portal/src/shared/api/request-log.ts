/**
 * WHAT   `RequestLog`: a small observable store of the last ~300 API calls and WebSocket control
 *        messages, plus cheap counters for high-rate socket traffic.
 * WHY    The Study panel shows every request the moment it happens, with its explanation. The
 *        browser's Network tab cannot show why a request was sent; this log can, because the
 *        app's own clients report to it.
 * TOPIC  Observer pattern; external stores for `useSyncExternalStore`; ring buffers; throttled
 *        notifications; doing almost nothing on a hot path.
 * HOW    - `httpObserver` and `realtimeObserver` are injected into the clients in the composition
 *          root (app/bootstrap.ts). The clients never import this file.
 *        - Entries live in a fixed-size ring buffer: memory stays flat however long the app runs.
 *        - `getSnapshot()` returns the same array until something changes (newest first), so
 *          `useSyncExternalStore` re-renders only on real changes.
 *        - Listeners are told at most once per 100 ms (first change at once, then a trailing
 *          call), so a burst of requests causes one render, not fifty.
 *        - Socket `event` messages (up to 500 per second) are NOT entries: we only count them per
 *          topic and keep a reference to the last one. Ping/pong: counters only. The panel reads
 *          the counters with `getWsCounters()` about once per second.
 *        - Previews are built with a bounded JSON writer that stops after 2 kB, so a big response
 *          costs the same as a small one.
 * TRADE-OFF  A module of our own instead of reading the Network tab: more code, but it can explain
 *        each request and it works the same in tests. Old entries fall off after 300.
 * SAY IT "The clients take an injected observer, so the request log sees every call without the
 *        clients knowing it exists."
 * SEE    apps/portal/src/shared/api/http-client.ts, apps/portal/src/shared/realtime/realtime-client.ts,
 *        apps/portal/src/study/match-request.ts, learn/react-internals/use-sync-external-store
 */
import type { ClientMessage, ServerMessage } from '@atlas/domain';
import type { ConnectionStatus } from '../realtime/connection-machine.ts';
import type { RealtimeObserver } from '../realtime/realtime-client.ts';
import type { HttpMethod, HttpObserver, HttpOutcome } from './http-client.ts';

/** The WebSocket's own path: socket open, close and reconnect entries use it. */
export const WS_SOCKET_PATH = '/ws/events';

/** One HTTP request. */
export interface HttpLogEntry {
  readonly kind: 'http';
  readonly id: number;
  readonly method: HttpMethod;
  /** Path without the API base, e.g. '/customers/cus_000001'. */
  readonly path: string;
  /** Query string without '?', '' when none. */
  readonly query: string;
  /** Names of the query parameters (for matching notes that share a path). */
  readonly queryKeys: readonly string[];
  /** Top-level keys of the JSON body (for matching notes that share a path). */
  readonly bodyKeys: readonly string[];
  /** Epoch ms. */
  readonly startedAt: number;
  /** 'pending' until the request ends. */
  readonly outcome: HttpOutcome | 'pending';
  readonly status: number | null;
  readonly ok: boolean;
  readonly aborted: boolean;
  readonly durationMs: number | null;
  readonly requestPreview: string | null;
  readonly responsePreview: string | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  /** The app route when the request started (from `getPage`), or null when unknown. */
  readonly page: string | null;
}

/** One WebSocket control message or connection change. */
export interface WsLogEntry {
  readonly kind: 'ws';
  readonly id: number;
  /** 'out' = we sent it, 'in' = the server sent it, 'status' = the connection changed. */
  readonly direction: 'out' | 'in' | 'status';
  /**
   * Message type ('subscribe', 'snapshot', 'welcome', 'error', 'gap') or, for 'status' entries,
   * the new connection status ('connecting', 'open', 'reconnecting', 'closed').
   */
  readonly type: string;
  /** What notes match against: the message type, or WS_SOCKET_PATH for status entries. */
  readonly path: string;
  /** Topic(s) of the message, joined with ', ', or null. */
  readonly topic: string | null;
  readonly startedAt: number;
  readonly preview: string | null;
  /** For 'out': false when the socket was not open and the message was dropped. */
  readonly delivered: boolean;
  readonly page: string | null;
}

export type LogEntry = HttpLogEntry | WsLogEntry;

/** Per-topic counter for high-rate `event` messages. */
export interface TopicCounter {
  readonly topic: string;
  readonly count: number;
  readonly lastSeq: number;
  readonly lastAt: number;
  /** A bounded preview of the last event, made when read (not per message). */
  readonly lastPreview: string;
}

export interface WsCounters {
  readonly topics: readonly TopicCounter[];
  readonly pings: number;
  readonly pongs: number;
}

export interface RequestLogOptions {
  /** How many entries to keep. Default 300. */
  capacity?: number;
  /** Max characters of a body or response preview. Default 2048. */
  previewChars?: number;
  /** The current app route, stored on each entry so the panel can filter "This page". */
  getPage?: () => string | null;
  /** Clock, injectable for tests. */
  now?: () => number;
  /** Minimum time between two listener calls, in ms. Default 100. */
  notifyEveryMs?: number;
}

/**
 * Writes JSON for `value` but stops after `max` characters, so the cost is bounded by `max`,
 * not by the size of the value.
 * @example boundedJson({ a: [1, 2, 3] }, 100) // '{"a":[1,2,3]}'
 */
export function boundedJson(value: unknown, max: number): string {
  const parts: string[] = [];
  let length = 0;
  const push = (text: string): boolean => {
    parts.push(text);
    length += text.length;
    return length < max;
  };
  const seen = new Set<object>();
  const write = (v: unknown): boolean => {
    if (v === null || v === undefined) return push('null');
    if (typeof v === 'string') return push(JSON.stringify(v.length > max ? v.slice(0, max) : v));
    if (typeof v === 'number' || typeof v === 'boolean') return push(String(v));
    if (typeof v !== 'object') return push('null');
    // PITFALL: a cycle would loop forever; real JSON responses have none, but be safe.
    if (seen.has(v)) return push('"[cycle]"');
    seen.add(v);
    if (Array.isArray(v)) {
      if (!push('[')) return false;
      for (let i = 0; i < v.length; i++) {
        if (i > 0 && !push(',')) return false;
        if (!write(v[i])) return false;
      }
      return push(']');
    }
    if (!push('{')) return false;
    let first = true;
    for (const [key, item] of Object.entries(v)) {
      if (item === undefined) continue;
      if (!first && !push(',')) return false;
      first = false;
      if (!push(`${JSON.stringify(key)}:`)) return false;
      if (!write(item)) return false;
    }
    return push('}');
  };
  const complete = write(value);
  const text = parts.join('');
  return complete && text.length <= max ? text : `${text.slice(0, max)}… (truncated)`;
}

/** Top-level keys of a plain object, else []. @example objectKeys({ a: 1 }) // ['a'] */
function objectKeys(value: unknown): string[] {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.keys(value) : [];
}

/** Query parameter names of a query string. @example queryKeysOf('a=1&b=2') // ['a', 'b'] */
function queryKeysOf(query: string): string[] {
  return query ? [...new Set(new URLSearchParams(query).keys())] : [];
}

interface MutableCounter {
  count: number;
  lastSeq: number;
  lastAt: number;
  last: unknown;
}

/**
 * The request log store.
 * @example
 * const log = new RequestLog({ getPage: () => location.pathname });
 * const http = new FetchHttpClient({ baseUrl, observer: log.httpObserver });
 * const entries = useSyncExternalStore(log.subscribe, log.getSnapshot);
 */
export class RequestLog {
  private readonly capacity: number;
  private readonly previewChars: number;
  private readonly getPage: () => string | null;
  private readonly now: () => number;
  private readonly notifyEveryMs: number;

  /** Ring buffer: `slots[(start + i) % capacity]` is the i-th oldest entry. */
  private slots: (LogEntry | undefined)[];
  private start = 0;
  private size = 0;
  private nextId = 1;
  /** HTTP id (from the client) -> our entry id, while the request is pending. */
  private readonly pending = new Map<number, number>();
  private snapshot: readonly LogEntry[] | null = null;

  private readonly listeners = new Set<() => void>();
  private notifyTimer: ReturnType<typeof setTimeout> | null = null;
  private notifyAgain = false;

  private readonly topicCounters = new Map<string, MutableCounter>();
  private pings = 0;
  private pongs = 0;

  constructor(options: RequestLogOptions = {}) {
    this.capacity = options.capacity ?? 300;
    this.previewChars = options.previewChars ?? 2048;
    this.getPage = options.getPage ?? (() => null);
    this.now = options.now ?? (() => Date.now());
    this.notifyEveryMs = options.notifyEveryMs ?? 100;
    this.slots = new Array<LogEntry | undefined>(this.capacity);
  }

  // --- the store API (arrow functions: stable references for useSyncExternalStore) -------

  /** Listen for changes; returns the unsubscribe function. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** All entries, newest first. The same array is returned until something changes. */
  readonly getSnapshot = (): readonly LogEntry[] => {
    if (this.snapshot) return this.snapshot;
    const list: LogEntry[] = [];
    for (let i = this.size - 1; i >= 0; i--) {
      const entry = this.slots[(this.start + i) % this.capacity];
      if (entry) list.push(entry);
    }
    this.snapshot = list;
    return list;
  };

  /** Counters for high-rate socket traffic. A new object per call: poll it, do not subscribe. */
  readonly getWsCounters = (): WsCounters => ({
    topics: [...this.topicCounters].map(([topic, c]) => ({
      topic,
      count: c.count,
      lastSeq: c.lastSeq,
      lastAt: c.lastAt,
      lastPreview: boundedJson(c.last, this.previewChars),
    })),
    pings: this.pings,
    pongs: this.pongs,
  });

  /** Removes every entry and counter. */
  readonly clear = (): void => {
    this.slots = new Array<LogEntry | undefined>(this.capacity);
    this.start = 0;
    this.size = 0;
    this.pending.clear();
    this.topicCounters.clear();
    this.pings = 0;
    this.pongs = 0;
    this.changed();
  };

  // --- observers injected into the clients -------------------------------------------------

  /** Pass to `FetchHttpClient({ observer })`. */
  readonly httpObserver: HttpObserver = {
    onRequestStart: (start) => {
      const id = this.nextId++;
      this.pending.set(start.id, id);
      this.push({
        kind: 'http',
        id,
        method: start.method,
        path: start.path,
        query: start.query,
        queryKeys: queryKeysOf(start.query),
        bodyKeys: objectKeys(start.bodyValue),
        startedAt: start.startedAt,
        outcome: 'pending',
        status: null,
        ok: false,
        aborted: false,
        durationMs: null,
        requestPreview: start.body === undefined ? null : this.truncate(start.body),
        responsePreview: null,
        errorCode: null,
        errorMessage: null,
        page: this.getPage(),
      });
    },
    onRequestEnd: (end) => {
      const id = this.pending.get(end.id);
      if (id === undefined) return;
      this.pending.delete(end.id);
      this.update(id, (entry) =>
        entry.kind === 'http'
          ? {
              ...entry,
              outcome: end.outcome,
              status: end.status,
              ok: end.outcome === 'ok',
              aborted: end.outcome === 'aborted',
              durationMs: end.durationMs,
              responsePreview: end.data === undefined ? null : boundedJson(end.data, this.previewChars),
              errorCode: end.errorCode ?? null,
              errorMessage: end.errorMessage ?? null,
            }
          : entry,
      );
    },
  };

  /** Pass to `WebSocketRealtimeClient({ observer })`. */
  readonly realtimeObserver: RealtimeObserver = {
    onSend: (message: ClientMessage, delivered: boolean) => {
      if (message.type === 'ping') {
        this.pings++; // counter only: one every 15 s forever is noise in a list
        return;
      }
      const topic = message.type === 'snapshot' ? message.topic : message.topics.join(', ');
      this.pushWs('out', message.type, message.type, topic, message, delivered);
    },
    onReceive: (message: ServerMessage) => {
      // HOT PATH: up to hundreds of calls per second. Count and keep a reference; nothing else.
      if (message.type === 'event') {
        const counter = this.topicCounters.get(message.topic);
        if (counter) {
          counter.count++;
          counter.lastSeq = message.seq;
          counter.lastAt = message.sentAt;
          counter.last = message;
        } else {
          this.topicCounters.set(message.topic, {
            count: 1,
            lastSeq: message.seq,
            lastAt: message.sentAt,
            last: message,
          });
        }
        return;
      }
      if (message.type === 'pong') {
        this.pongs++;
        return;
      }
      const topic = message.type === 'snapshot' ? message.topic : null;
      this.pushWs('in', message.type, message.type, topic, message, true);
    },
    onStatus: (status: ConnectionStatus) => {
      this.pushWs('status', status, WS_SOCKET_PATH, null, null, true);
    },
    onGap: (topic: string, expected: number, received: number) => {
      this.pushWs('in', 'gap', 'gap', topic, { expected, received, lost: received - expected }, true);
    },
  };

  // --- internals ---------------------------------------------------------------------------

  private truncate(text: string): string {
    return text.length > this.previewChars ? `${text.slice(0, this.previewChars)}… (truncated)` : text;
  }

  private pushWs(
    direction: WsLogEntry['direction'],
    type: string,
    path: string,
    topic: string | null,
    message: unknown,
    delivered: boolean,
  ): void {
    this.push({
      kind: 'ws',
      id: this.nextId++,
      direction,
      type,
      path,
      topic,
      startedAt: this.now(),
      preview: message === null ? null : boundedJson(message, this.previewChars),
      delivered,
      page: this.getPage(),
    });
  }

  private push(entry: LogEntry): void {
    if (this.size < this.capacity) {
      this.slots[(this.start + this.size) % this.capacity] = entry;
      this.size++;
    } else {
      // Full: overwrite the oldest entry and move the start forward.
      this.slots[this.start] = entry;
      this.start = (this.start + 1) % this.capacity;
    }
    this.changed();
  }

  private update(id: number, change: (entry: LogEntry) => LogEntry): void {
    // Pending requests are recent, so search from the newest end.
    for (let i = this.size - 1; i >= 0; i--) {
      const slot = (this.start + i) % this.capacity;
      const entry = this.slots[slot];
      if (entry?.id === id) {
        // WHY a new object: React compares by reference; a mutated entry would not re-render.
        this.slots[slot] = change(entry);
        this.changed();
        return;
      }
    }
  }

  private changed(): void {
    this.snapshot = null;
    if (this.listeners.size === 0) return; // nobody is looking (panel closed): no timers at all
    if (this.notifyTimer !== null) {
      this.notifyAgain = true;
      return;
    }
    this.emit();
    // Throttle: one leading call now, then at most one trailing call per window.
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null;
      if (this.notifyAgain) {
        this.notifyAgain = false;
        this.changed();
      }
    }, this.notifyEveryMs);
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

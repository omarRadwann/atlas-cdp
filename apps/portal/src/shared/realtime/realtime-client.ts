/**
 * WHAT   `RealtimeClient` interface and its WebSocket implementation.
 * WHY    Live features need a connection that survives drops, notices lost messages and
 *        lets many components listen to topics, without each one managing a socket.
 * TOPIC  Adapter pattern; Observer (pub/sub); reconnect with backoff and jitter; heartbeats;
 *        sequence-gap detection and snapshot resync.
 * HOW    - One socket for the app. `subscribe(topic, listener)` adds a listener; the first
 *          listener of a topic sends `subscribe` to the server, the last one `unsubscribe`.
 *        - Status follows the state machine in `connection-machine.ts`.
 *        - On unexpected close: wait `backoffDelay(attempt)` and reconnect. After reconnect,
 *          re-subscribe and ask for a snapshot of each topic (we may have missed events).
 *        - Each event has a per-topic `seq`. A jump (41 -> 43) is a gap: we count it and ask
 *          for a snapshot. Old or repeated seqs are dropped.
 *        - Heartbeat: a `ping` every 15 s; if no `pong` within 5 s, we close and reconnect
 *          (a "half-open" socket can look open while no data flows).
 *        - Timers, randomness and the socket factory are injected, so tests use fake timers
 *          and a fake socket.
 *        Listeners get raw events; batching is the consumer's job (see `createBatcher`).
 *        - An optional injected `observer` hears sent and received messages, status changes and
 *          gaps (the Study panel's request log). It costs one function call per message.
 * TRADE-OFF  One shared socket is efficient but couples topics: a slow listener delays others.
 *        SSE would be simpler for server-to-client only; polling is simpler but late and wasteful.
 * SAY IT "Reconnect with jittered backoff, number every message, and resync from a snapshot after any gap."
 * SEE    packages/domain/src/realtime/protocol.ts, learn/realtime/reconnect
 */
import { ServerMessageSchema, type ClientMessage, type ServerMessage } from '@atlas/domain';
import { backoffDelay, transition, type ConnectionEvent, type ConnectionStatus } from './connection-machine.ts';

export interface RealtimeEvent {
  readonly topic: string;
  readonly seq: number;
  readonly sentAt: number;
  readonly payload: unknown;
}

export interface RealtimeSnapshot {
  readonly topic: string;
  readonly seq: number;
  readonly data: unknown;
}

export interface TopicListener {
  onEvent: (event: RealtimeEvent) => void;
  /** Called with the full state after connect, reconnect or a detected gap. */
  onSnapshot?: (snapshot: RealtimeSnapshot) => void;
}

export interface RealtimeStats {
  readonly messages: number;
  readonly gaps: number;
  readonly reconnects: number;
}

export type Unsubscribe = () => void;

/** What features depend on. */
export interface RealtimeClient {
  connect(): void;
  disconnect(): void;
  getStatus(): ConnectionStatus;
  onStatusChange(listener: (status: ConnectionStatus) => void): Unsubscribe;
  subscribe(topic: string, listener: TopicListener): Unsubscribe;
  requestSnapshot(topic: string): void;
  getStats(): RealtimeStats;
}

/**
 * Hears what happens on the socket. The Study panel's request log implements it.
 * WHY: the client stays unaware of the log (dependency inversion); tests pass a spy.
 * PITFALL: `onReceive` runs for every message (hundreds per second on the live dashboard), so an
 * observer must do very little work there (count, keep a reference), never render.
 */
export interface RealtimeObserver {
  /** A message we sent; `delivered` is false when the socket was not open and it was dropped. */
  onSend(message: ClientMessage, delivered: boolean): void;
  /** A valid message from the server (after schema parsing). */
  onReceive(message: ServerMessage): void;
  /** The connection status changed (connecting, open, reconnecting, closed). */
  onStatus(status: ConnectionStatus): void;
  /** A sequence gap: `expected` was missing, `received` arrived instead. */
  onGap(topic: string, expected: number, received: number): void;
}

/** The parts of WebSocket we use; lets tests pass a small fake. */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: Event) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
}

export interface WebSocketRealtimeClientOptions {
  url: string;
  createSocket?: (url: string) => SocketLike;
  setTimeout?: (callback: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
  random?: () => number;
  backoff?: { baseMs: number; maxMs: number };
  heartbeat?: { intervalMs: number; timeoutMs: number };
  /** Optional listener for messages and status changes (the Study panel's request log). */
  observer?: RealtimeObserver | undefined;
}

/** Calls the observer safely: a bug in the log must never break the connection. */
function safely(call: () => void): void {
  try {
    call();
  } catch {
    // Ignored on purpose: the log is a study aid.
  }
}

const OPEN = 1;

/**
 * WebSocket implementation of RealtimeClient.
 * @example
 * const realtime = new WebSocketRealtimeClient({ url: 'ws://localhost:5173/atlas-cdp/ws/events' });
 * realtime.connect();
 * const stop = realtime.subscribe('events', { onEvent: (e) => batcher.push(e) });
 */
export class WebSocketRealtimeClient implements RealtimeClient {
  private status: ConnectionStatus = 'idle';
  private socket: SocketLike | null = null;
  private attempt = 0;
  private stats = { messages: 0, gaps: 0, reconnects: 0 };
  private readonly statusListeners = new Set<(status: ConnectionStatus) => void>();
  private readonly topics = new Map<string, Set<TopicListener>>();
  private readonly lastSeq = new Map<string, number>();
  private retryTimer: unknown = null;
  private heartbeatTimer: unknown = null;
  private pongTimer: unknown = null;

  private readonly createSocket: (url: string) => SocketLike;
  private readonly setTimer: (callback: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private readonly random: () => number;
  private readonly backoff: { baseMs: number; maxMs: number };
  private readonly heartbeat: { intervalMs: number; timeoutMs: number };

  constructor(private readonly options: WebSocketRealtimeClientOptions) {
    this.createSocket = options.createSocket ?? ((url) => new WebSocket(url));
    // WHY arrow wrappers: they read the global at call time, so fake timers installed later still work.
    this.setTimer = options.setTimeout ?? ((cb, ms) => globalThis.setTimeout(cb, ms));
    this.clearTimer =
      options.clearTimeout ??
      ((handle) => {
        globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>);
      });
    this.random = options.random ?? Math.random;
    this.backoff = options.backoff ?? { baseMs: 500, maxMs: 15_000 };
    this.heartbeat = options.heartbeat ?? { intervalMs: 15_000, timeoutMs: 5_000 };
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getStats(): RealtimeStats {
    return { ...this.stats };
  }

  onStatusChange(listener: (status: ConnectionStatus) => void): Unsubscribe {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  connect(): void {
    if (this.status !== 'idle' && this.status !== 'closed') return;
    this.attempt = 0;
    this.dispatch('CONNECT');
    this.open();
  }

  disconnect(): void {
    this.clearTimer(this.retryTimer);
    // Reset the handle too: a cleared timer id left in the field looks like a pending retry.
    this.retryTimer = null;
    this.stopHeartbeat();
    this.dispatch('DISCONNECT');
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, 'Client disconnect');
  }

  subscribe(topic: string, listener: TopicListener): Unsubscribe {
    let listeners = this.topics.get(topic);
    if (!listeners) {
      listeners = new Set();
      this.topics.set(topic, listeners);
      this.send({ type: 'subscribe', topics: [topic] });
      this.send({ type: 'snapshot', topic });
    }
    listeners.add(listener);
    return () => {
      const set = this.topics.get(topic);
      if (!set) return;
      set.delete(listener);
      if (set.size === 0) {
        this.topics.delete(topic);
        this.lastSeq.delete(topic);
        this.send({ type: 'unsubscribe', topics: [topic] });
      }
    };
  }

  requestSnapshot(topic: string): void {
    this.send({ type: 'snapshot', topic });
  }

  private dispatch(event: ConnectionEvent): void {
    const next = transition(this.status, event);
    if (next === this.status) return;
    this.status = next;
    const observer = this.options.observer;
    if (observer) safely(() => observer.onStatus(next));
    for (const listener of this.statusListeners) listener(next);
  }

  private send(message: ClientMessage): void {
    // Messages sent while not open are dropped on purpose: on open we re-send all subscriptions.
    const delivered = this.socket?.readyState === OPEN;
    if (delivered) this.socket?.send(JSON.stringify(message));
    const observer = this.options.observer;
    if (observer) safely(() => observer.onSend(message, delivered));
  }

  private open(): void {
    const socket = this.createSocket(this.options.url);
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      if (this.attempt > 0) this.stats.reconnects++;
      this.attempt = 0;
      this.dispatch('OPENED');
      const topics = [...this.topics.keys()];
      if (topics.length > 0) {
        this.send({ type: 'subscribe', topics });
        // After any (re)connect we may have missed events: resync each topic.
        for (const topic of topics) this.send({ type: 'snapshot', topic });
      }
      this.startHeartbeat();
    };
    socket.onmessage = (event) => {
      if (this.socket === socket) this.handleMessage(event.data);
    };
    socket.onclose = () => {
      // PITFALL: an old socket's late close event must not tear down the new connection.
      if (this.socket !== socket) return;
      this.socket = null;
      this.stopHeartbeat();
      if (this.status === 'closed') return;
      this.dispatch('LOST');
      this.scheduleReconnect();
    };
    socket.onerror = () => {
      // The browser always follows an error with a close event; reconnect is handled there.
    };
  }

  private scheduleReconnect(): void {
    const delay = backoffDelay(this.attempt, { ...this.backoff, random: this.random });
    this.attempt++;
    this.retryTimer = this.setTimer(() => {
      this.retryTimer = null;
      if (this.status !== 'reconnecting') return;
      this.dispatch('RETRY');
      this.open();
    }, delay);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    const beat = () => {
      this.send({ type: 'ping', at: Date.now() });
      this.pongTimer = this.setTimer(() => {
        // No pong in time: the connection is dead even if the socket looks open.
        this.socket?.close(4001, 'Heartbeat timeout');
      }, this.heartbeat.timeoutMs);
      this.heartbeatTimer = this.setTimer(beat, this.heartbeat.intervalMs);
    };
    this.heartbeatTimer = this.setTimer(beat, this.heartbeat.intervalMs);
  }

  private stopHeartbeat(): void {
    this.clearTimer(this.heartbeatTimer);
    this.clearTimer(this.pongTimer);
    this.heartbeatTimer = null;
    this.pongTimer = null;
  }

  private handleMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return;
    }
    const parsed = ServerMessageSchema.safeParse(json);
    if (!parsed.success) return;
    const message = parsed.data;
    this.stats.messages++;
    const observer = this.options.observer;
    if (observer) safely(() => observer.onReceive(message));

    switch (message.type) {
      case 'event': {
        const last = this.lastSeq.get(message.topic);
        if (last !== undefined && message.seq <= last) return; // duplicate or late: drop
        if (last !== undefined && message.seq > last + 1) {
          this.stats.gaps++;
          if (observer) safely(() => observer.onGap(message.topic, last + 1, message.seq));
          this.requestSnapshot(message.topic);
        }
        this.lastSeq.set(message.topic, message.seq);
        const event: RealtimeEvent = {
          topic: message.topic,
          seq: message.seq,
          sentAt: message.sentAt,
          payload: message.payload,
        };
        for (const listener of this.topics.get(message.topic) ?? []) listener.onEvent(event);
        return;
      }
      case 'snapshot': {
        this.lastSeq.set(message.topic, message.seq);
        const snapshot: RealtimeSnapshot = { topic: message.topic, seq: message.seq, data: message.data };
        for (const listener of this.topics.get(message.topic) ?? []) listener.onSnapshot?.(snapshot);
        return;
      }
      case 'pong':
        this.clearTimer(this.pongTimer);
        this.pongTimer = null;
        return;
      case 'welcome':
      case 'error':
        return;
    }
  }
}

/**
 * Builds the WebSocket URL for a path under the app's base path.
 * @example
 * realtimeUrl('/atlas-cdp/', 'ws/events', window.location); // 'ws://host/atlas-cdp/ws/events'
 */
export function realtimeUrl(baseUrl: string, path: string, location: { protocol: string; host: string }): string {
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${location.host}${baseUrl}${path}`;
}

/**
 * WHAT   The live-event simulator behind the mocked WebSocket: connections, topics, sequence
 *        numbers, snapshots, dropped messages and forced disconnects.
 * WHY    The live dashboard and pipeline runs need a server that pushes data. On GitHub Pages
 *        there is no server, so this module plays that role inside the browser.
 * TOPIC  Real-time: pub/sub (Observer pattern), sequence numbers, snapshots.
 * HOW    Each open connection keeps the topics it subscribed to and one `seq` counter per topic.
 *        `publish(topic, payload)` sends to every subscriber with that connection's next seq.
 *        One shared timer creates customer events at the dev-panel rate (1-500 per second) on
 *        the `events` topic. With a drop rate, some seq numbers are used but not sent, so the
 *        client sees a gap and must ask for a snapshot.
 *        Stage 2 features can publish to their own topics, e.g. `pipeline-run:<id>`.
 *        A connection leaves the set on its "close" event, and also whenever we find its socket
 *        already closed (see `isClosed`), so the counts never include dead sockets.
 * TRADE-OFF  Everything runs on the main thread of the page. At 500 events per second this
 *        costs some CPU that a real server would carry.
 * SAY IT "The server numbers every message per topic, so loss is detectable and a snapshot repairs it."
 * SEE    packages/domain/src/realtime/protocol.ts, apps/portal/src/shared/realtime/realtime-client.ts
 */
import { EVENTS_TOPIC, RingBuffer, type CustomerEvent, type ServerMessage } from '@atlas/domain';
import type { WebSocketHandlerConnection } from 'msw';
import { createLiveEvent } from '../db/customers.ts';
import { getSettings, onSettingsChange } from '../db/settings.ts';

type Client = WebSocketHandlerConnection['client'];

interface Connection {
  readonly client: Client;
  readonly topics: Set<string>;
  readonly seqs: Map<string, number>;
}

const connections = new Set<Connection>();
/** Shared "server state" that snapshots describe. */
const recent = new RingBuffer<CustomerEvent>(50);
const totals = { events: 0, byChannel: {} as Record<string, number>, byType: {} as Record<string, number> };

const TICK_MS = 100;
let timer: ReturnType<typeof setInterval> | null = null;
let carry = 0;

/**
 * True when the client's socket is closing or closed.
 * WHY: React Strict Mode (development) opens the socket, closes it at once, then opens a new one.
 * MSW can deliver the "connection" event of the first socket AFTER it already closed, so its
 * "close" listener is added too late and never runs. Without this check that dead connection
 * stayed in the set forever, and `POST /api/dev/disconnect` reported `{"closed":2}` in one tab.
 * The handle type does not promise a `socket`, so we read it as `unknown` and narrow.
 */
function isClosed(client: Client): boolean {
  const socket: unknown = Reflect.get(client, 'socket');
  if (typeof socket !== 'object' || socket === null || !('readyState' in socket)) return false;
  const { readyState } = socket;
  return readyState === WebSocket.CLOSING || readyState === WebSocket.CLOSED;
}

/** Removes connections whose socket is gone. Cheap: there are only a few connections. */
function pruneClosed(): void {
  for (const connection of connections) if (isClosed(connection.client)) connections.delete(connection);
}

function send(connection: Connection, message: ServerMessage): void {
  connection.client.send(JSON.stringify(message));
}

/** The snapshot data for a topic (only `events` has one in Stage 1). */
function snapshotData(topic: string): unknown {
  if (topic === EVENTS_TOPIC) {
    return { totalEvents: totals.events, byChannel: totals.byChannel, byType: totals.byType, recent: recent.toArray() };
  }
  return null;
}

/**
 * Sends a payload to every connection subscribed to `topic`.
 * @example
 * publish('pipeline-run:pip_1', { node: 'filter', rows: 1200 });
 */
export function publish(topic: string, payload: unknown): void {
  const { dropRate } = getSettings();
  const sentAt = Date.now();
  for (const connection of connections) {
    if (!connection.topics.has(topic)) continue;
    const seq = (connection.seqs.get(topic) ?? 0) + 1;
    connection.seqs.set(topic, seq);
    // Simulated loss: the number is used up, but the message never arrives.
    if (dropRate > 0 && Math.random() < dropRate) continue;
    send(connection, { type: 'event', topic, seq, sentAt, payload });
  }
}

function tick(): void {
  carry += (getSettings().eventRate * TICK_MS) / 1000;
  const count = Math.floor(carry);
  carry -= count;
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const event = createLiveEvent(now);
    recent.push(event);
    totals.events++;
    totals.byChannel[event.channel] = (totals.byChannel[event.channel] ?? 0) + 1;
    totals.byType[event.type] = (totals.byType[event.type] ?? 0) + 1;
    publish(EVENTS_TOPIC, event);
  }
}

function updateTimer(): void {
  const anyoneListening = [...connections].some((c) => c.topics.has(EVENTS_TOPIC));
  if (anyoneListening && timer === null) timer = setInterval(tick, TICK_MS);
  // WHY stop when idle: a timer with no listeners wastes CPU and keeps Node tests alive.
  if (!anyoneListening && timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

onSettingsChange(() => {
  carry = 0;
});

/**
 * Registers a new client connection and wires its messages.
 * @example
 * link.addEventListener('connection', ({ client }) => acceptConnection(client));
 */
export function acceptConnection(client: Client): void {
  // PITFALL: a socket can be closed before we see its "connection" event (Strict Mode closes it
  // at once). Its "close" event has already fired, so registering it would leak it forever.
  if (isClosed(client)) return;
  const connection: Connection = { client, topics: new Set(), seqs: new Map() };
  connections.add(connection);
  send(connection, { type: 'welcome', connectionId: client.id });

  client.addEventListener('message', (event) => {
    let message: unknown;
    try {
      message = typeof event.data === 'string' ? JSON.parse(event.data) : null;
    } catch {
      message = null;
    }
    handleClientMessage(connection, message);
  });
  client.addEventListener('close', () => {
    connections.delete(connection);
    updateTimer();
  });
}

function handleClientMessage(connection: Connection, raw: unknown): void {
  if (typeof raw !== 'object' || raw === null || !('type' in raw)) {
    send(connection, { type: 'error', message: 'Messages must be JSON objects with a "type".' });
    return;
  }
  const message = raw as { type: unknown; topics?: unknown; topic?: unknown; at?: unknown };
  const topics = Array.isArray(message.topics) ? message.topics.filter((t): t is string => typeof t === 'string') : [];
  switch (message.type) {
    case 'subscribe':
      topics.forEach((t) => connection.topics.add(t));
      updateTimer();
      return;
    case 'unsubscribe':
      topics.forEach((t) => connection.topics.delete(t));
      updateTimer();
      return;
    case 'snapshot': {
      const topic = typeof message.topic === 'string' ? message.topic : '';
      send(connection, { type: 'snapshot', topic, seq: connection.seqs.get(topic) ?? 0, data: snapshotData(topic) });
      return;
    }
    case 'ping':
      send(connection, { type: 'pong', at: typeof message.at === 'number' ? message.at : Date.now() });
      return;
    default:
      send(connection, { type: 'error', message: 'Unknown message type.' });
  }
}

/**
 * Closes every open connection, to let the reader watch the client reconnect.
 * @example disconnectAll(); // clients see close code 4000
 */
export function disconnectAll(): number {
  pruneClosed();
  const open = [...connections];
  for (const connection of open) {
    connection.client.close(4000, 'Simulated disconnect');
    // Do not wait for the "close" event: the count must be right even if it never comes.
    connections.delete(connection);
  }
  updateTimer();
  return open.length;
}

/** Number of open connections (dev panel and tests). @example connectionCount() */
export function connectionCount(): number {
  pruneClosed();
  return connections.size;
}

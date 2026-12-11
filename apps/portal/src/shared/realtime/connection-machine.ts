/**
 * WHAT   The connection status state machine used by RealtimeClient.
 * WHY    A socket has many moments: never started, connecting, open, waiting to retry, closed
 *        on purpose. Booleans like `isConnected` + `isRetrying` allow impossible mixes.
 *        A state machine allows only the transitions we list.
 * TOPIC  State machine pattern; discriminated string unions; exhaustive tables.
 * HOW    `TRANSITIONS[status][event]` gives the next status, or nothing when the event is
 *        not allowed in that status (then the status does not change).
 *        The table type `Record<Status, Partial<Record<Event, Status>>>` makes the compiler
 *        check every status and event name.
 * TRADE-OFF  More ceremony than two booleans; but bugs like "retrying while closed" cannot happen.
 * SAY IT "Model the connection as a state machine so impossible states are unrepresentable."
 * SEE    apps/portal/src/shared/realtime/realtime-client.ts, learn/patterns/state-machine
 */

export const CONNECTION_STATUSES = ['idle', 'connecting', 'open', 'reconnecting', 'closed'] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export type ConnectionEvent = 'CONNECT' | 'OPENED' | 'LOST' | 'RETRY' | 'DISCONNECT';

const TRANSITIONS: Record<ConnectionStatus, Partial<Record<ConnectionEvent, ConnectionStatus>>> = {
  idle: { CONNECT: 'connecting' },
  connecting: { OPENED: 'open', LOST: 'reconnecting', DISCONNECT: 'closed' },
  open: { LOST: 'reconnecting', DISCONNECT: 'closed' },
  reconnecting: { RETRY: 'connecting', DISCONNECT: 'closed' },
  closed: { CONNECT: 'connecting' },
};

/**
 * Next status for an event, or the same status when the event is not allowed.
 * @example
 * transition('open', 'LOST'); // 'reconnecting'
 * transition('idle', 'LOST'); // 'idle' (ignored)
 */
export function transition(status: ConnectionStatus, event: ConnectionEvent): ConnectionStatus {
  return TRANSITIONS[status][event] ?? status;
}

/**
 * Delay before reconnect attempt `attempt` (0-based): exponential backoff with "equal jitter".
 * WHY jitter: if a server restarts, thousands of clients must not all retry at the same millisecond.
 * @example
 * backoffDelay(3, { baseMs: 500, maxMs: 15000, random: () => 0.5 }); // 3000
 */
export function backoffDelay(
  attempt: number,
  options: { baseMs: number; maxMs: number; random: () => number },
): number {
  const exp = Math.min(options.maxMs, options.baseMs * 2 ** attempt);
  // Equal jitter: half fixed, half random. Never zero, never above the cap.
  return Math.round(exp / 2 + (exp / 2) * options.random());
}

/**
 * WHAT   React hooks over RealtimeClient: `useRealtimeStatus` and `useRealtimeTopic`.
 * WHY    Components need the connection status and topic events without managing
 *        subscriptions and cleanups by hand.
 * TOPIC  `useSyncExternalStore`; effects with cleanup; the "latest ref" pattern.
 * HOW    `useRealtimeStatus` subscribes to an external store (the client) the React 18+ way,
 *        which is safe with concurrent rendering (no tearing).
 *        `useRealtimeTopic` subscribes in an effect and unsubscribes in its cleanup. The
 *        handler is kept in a ref, so a new handler each render does not re-subscribe.
 * SAY IT "External mutable sources go through useSyncExternalStore, not useState + useEffect."
 * SEE    learn/react-internals/use-sync-external-store
 * TRADE-OFF  A ref for the latest handler avoids re-subscribing, but the handler is read one render late in theory.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useRealtimeClient } from '../api/clients-context.ts';
import type { ConnectionStatus } from './connection-machine.ts';
import type { RealtimeEvent, RealtimeSnapshot } from './realtime-client.ts';

/**
 * The current connection status; re-renders only when it changes.
 * @example const status = useRealtimeStatus(); // 'open'
 */
export function useRealtimeStatus(): ConnectionStatus {
  const client = useRealtimeClient();
  return useSyncExternalStore(
    (onChange) => client.onStatusChange(onChange),
    () => client.getStatus(),
  );
}

/**
 * Subscribes to a topic while the component is mounted.
 * WHY: push events into a batcher or store here; never `setState` per event.
 * @example
 * useRealtimeTopic('events', { onEvent: (e) => batcher.push(e) });
 */
export function useRealtimeTopic(
  topic: string,
  handlers: { onEvent: (event: RealtimeEvent) => void; onSnapshot?: (snapshot: RealtimeSnapshot) => void },
): void {
  const client = useRealtimeClient();
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(
    () =>
      client.subscribe(topic, {
        onEvent: (event) => {
          latest.current.onEvent(event);
        },
        onSnapshot: (snapshot) => latest.current.onSnapshot?.(snapshot),
      }),
    [client, topic],
  );
}

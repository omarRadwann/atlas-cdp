/**
 * WHAT   The message protocol spoken over the `/ws/events` WebSocket, as zod schemas.
 * WHY    Both ends (the mock server and the browser `RealtimeClient`) must agree on the shape.
 *        Messages arrive as text, so the client parses them with these schemas.
 * TOPIC  Real-time: message envelopes, sequence numbers, snapshots.
 * HOW    Client -> server: `subscribe`, `unsubscribe`, `snapshot` (ask for current state), `ping`.
 *        Server -> client: `welcome`, `event` (with a per-topic `seq`), `snapshot`, `pong`, `error`.
 *        `seq` grows by one per topic. If the client sees seq 41 then 43, it knows 42 was lost
 *        and asks for a snapshot to resync.
 * TRADE-OFF  JSON text is easy to debug but larger than a binary format (e.g. protobuf).
 * SAY IT "Every event carries a sequence number, so the client can detect gaps and resync from a snapshot."
 * SEE    apps/portal/src/shared/realtime/realtime-client.ts, packages/mock-server/src/realtime/handlers.ts
 */
import { z } from 'zod';

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('subscribe'), topics: z.array(z.string()) }),
  z.object({ type: z.literal('unsubscribe'), topics: z.array(z.string()) }),
  z.object({ type: z.literal('snapshot'), topic: z.string() }),
  z.object({ type: z.literal('ping'), at: z.number() }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('welcome'), connectionId: z.string() }),
  z.object({
    type: z.literal('event'),
    topic: z.string(),
    seq: z.number().int(),
    sentAt: z.number(),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal('snapshot'),
    topic: z.string(),
    /** The seq of the last event included in this snapshot. */
    seq: z.number().int(),
    data: z.unknown(),
  }),
  z.object({ type: z.literal('pong'), at: z.number() }),
  z.object({ type: z.literal('error'), message: z.string() }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

/** The topic that carries live customer events. */
export const EVENTS_TOPIC = 'events';

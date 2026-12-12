/**
 * WHAT   Schemas and small pure helpers for the live `events` topic: the snapshot shape, the
 *        percent-change maths for KPI deltas, and channel counting.
 * WHY    Socket payloads arrive as `unknown`. The portal must parse them before use, and the
 *        snapshot shape must match what the mock simulator sends.
 * TOPIC  Parsing at the boundary ("unknown in, typed out"); pure functions.
 * HOW    `EventsSnapshotSchema` describes `{ totalEvents, byChannel, byType, recent }`.
 *        Counts are partial records because a channel with no events yet has no key.
 *        `percentChange` returns null when the previous value is 0, because "+infinity %"
 *        is not a number a person can read.
 * TRADE-OFF  Parsing every live event with zod costs CPU (about a microsecond each). At 500
 *        events per second that is fine; at 50,000 we would validate a sample instead.
 * SAY IT "Every socket payload is unknown until a schema says otherwise."
 * SEE    packages/mock-server/src/realtime/simulator.ts, apps/portal/src/features/live-dashboard/live-pipeline.ts
 */
import { z } from 'zod';
import { CHANNELS, ChannelSchema, CustomerEventSchema, EventTypeSchema, type Channel } from '../entities/index.ts';

/** What the server sends for a `snapshot` of the `events` topic. */
export const EventsSnapshotSchema = z.object({
  totalEvents: z.number().int().nonnegative(),
  byChannel: z.partialRecord(ChannelSchema, z.number().int().nonnegative()),
  byType: z.partialRecord(EventTypeSchema, z.number().int().nonnegative()),
  recent: z.array(CustomerEventSchema),
});
export type EventsSnapshot = z.infer<typeof EventsSnapshotSchema>;

/** A count per channel with every channel present. */
export type ChannelCounts = Record<Channel, number>;

/** All channels at zero. @example const counts = emptyChannelCounts(); */
export function emptyChannelCounts(): ChannelCounts {
  // WHY build from CHANNELS: adding a channel to the domain list updates this without edits.
  return Object.fromEntries(CHANNELS.map((c) => [c, 0])) as ChannelCounts;
}

/**
 * Relative change from `previous` to `current` as a fraction (0.12 = +12%).
 * Returns null when there is no meaningful base (previous is 0 or not finite).
 * @example percentChange(110, 100); // 0.1
 */
export function percentChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return (current - previous) / Math.abs(previous);
}

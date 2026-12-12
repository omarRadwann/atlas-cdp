/**
 * WHAT   The live dashboard's Zustand store: ring buffers for the feed and the per-second
 *        chart, running counts, "hold" flags (user pause, hidden tab) and resync info.
 * WHY    Hundreds of events per second must reach the charts without one React render per
 *        event. The store is the one place that receives batches and tells views to redraw.
 * TOPIC  Zustand vanilla stores; ring buffers; "mutable data + version number" for hot paths;
 *        separating "data changed" from "please redraw".
 * HOW    - `data` is a mutable object created once: `RingBuffer` for the last 1,000 events,
 *          `SecondBuckets` for counts per second, counts per channel and per city.
 *        - `addMany(batch)` updates `data` in place, then bumps `version` with ONE `set`.
 *          Views select `version` (a number) and read `data` when it changes.
 *        - While held (user pause or hidden tab) `addMany` still updates `data` but skips
 *          `set`, so nothing re-renders and nothing is lost. Releasing the hold bumps
 *          `version` once: the views catch up in a single render.
 *        - `reset(snapshot)` adopts the server's totals after connect, reconnect or a gap.
 * TRADE-OFF  Mutating in place breaks the "state is immutable" habit. Copying a 1,000-item
 *        buffer up to 60 times a second would cost more than the whole render, so we accept
 *        it and keep the mutation inside this file. Immutable updates (immer) are the
 *        alternative when updates are rare.
 * SAY IT "For a hot stream, mutate a ring buffer in place and publish a version number; views redraw when the version moves."
 * SEE    packages/domain/src/batching/ring-buffer.ts, packages/domain/src/live-dashboard/second-buckets.ts,
 *        apps/portal/src/features/live-dashboard/live-pipeline.ts, learn/state/zustand
 */
import { CHANNELS, RingBuffer, type CustomerEvent } from '@atlas/domain';
import {
  SecondBuckets,
  emptyChannelCounts,
  type ChannelCounts,
  type EventsSnapshot,
} from '@atlas/domain/live-dashboard';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** A parsed live event plus its time as epoch ms (parsed once, used by every view). */
export type LiveEvent = CustomerEvent & { readonly at: number };

/** How many events the feed keeps. Older ones fall out of the ring. */
export const FEED_CAPACITY = 1000;
/** Seconds of per-second counts kept (the chart shows 60; the KPI delta needs 20). */
export const SECONDS_KEPT = 120;

/** Mutable data, created once per store. Read it after `version` changes. */
export interface LiveData {
  readonly feed: RingBuffer<LiveEvent>;
  readonly perSecond: SecondBuckets;
  readonly byChannel: ChannelCounts;
  /** Events per city seen in this session (the snapshot has no city counts). */
  readonly byCity: Map<string, number>;
  /** Server-wide total: snapshot base plus events received since. */
  totalEvents: number;
  /** Events this page received, held or not. Never reset; used for rates and "N new". */
  received: number;
  /** Number of `addMany` calls = store updates. Batched mode: about one per frame. */
  batches: number;
  lastBatchSize: number;
  /** Payloads that failed schema validation and were skipped. */
  invalid: number;
}

export type HoldReason = 'user' | 'hidden';

export interface LiveState {
  readonly data: LiveData;
  /** Bumps when views should redraw. Not bumped while held. */
  readonly version: number;
  readonly holds: Readonly<Record<HoldReason, boolean>>;
  /** `data.received` when the hold started; null when not held. */
  readonly receivedAtHold: number | null;
  /** Events that arrived during the last hold (shown once after release). */
  readonly caughtUp: number | null;
  readonly snapshots: number;
  /** Snapshots after the first one: each means "we reconnected or saw a gap and resynced". */
  readonly resyncs: number;
  readonly lastResyncAt: number | null;
  /** `data.received` when the last snapshot arrived. */
  readonly receivedAtSnapshot: number;

  addMany(events: readonly LiveEvent[]): void;
  reset(snapshot: EventsSnapshot, now: number): void;
  setHold(reason: HoldReason, on: boolean): void;
  countInvalid(): void;
  dismissCaughtUp(): void;
}

export type LiveStore = StoreApi<LiveState>;

function isHeld(holds: Readonly<Record<HoldReason, boolean>>): boolean {
  return holds.user || holds.hidden;
}

/**
 * Adds an `at` timestamp to a parsed event.
 * @example toLiveEvent(CustomerEventSchema.parse(payload))
 */
export function toLiveEvent(event: CustomerEvent): LiveEvent {
  return { ...event, at: Date.parse(event.occurredAt) };
}

/**
 * Creates one live store. Each dashboard mount (and each test) gets its own.
 * WHY a factory instead of a module-level store: a global store would keep data between
 * tests and between visits, and two dashboards could never be shown side by side.
 * @example
 * const store = createLiveStore();
 * store.getState().addMany(batch);
 */
export function createLiveStore(): LiveStore {
  const data: LiveData = {
    feed: new RingBuffer<LiveEvent>(FEED_CAPACITY),
    perSecond: new SecondBuckets(SECONDS_KEPT),
    byChannel: emptyChannelCounts(),
    byCity: new Map(),
    totalEvents: 0,
    received: 0,
    batches: 0,
    lastBatchSize: 0,
    invalid: 0,
  };

  return createStore<LiveState>()((set, get) => ({
    data,
    version: 0,
    holds: { user: false, hidden: false },
    receivedAtHold: null,
    caughtUp: null,
    snapshots: 0,
    resyncs: 0,
    lastResyncAt: null,
    receivedAtSnapshot: 0,

    addMany(events) {
      if (events.length === 0) return;
      for (const event of events) {
        data.feed.push(event);
        data.perSecond.add(event.at);
        data.byChannel[event.channel] += 1;
        data.byCity.set(event.city, (data.byCity.get(event.city) ?? 0) + 1);
      }
      data.totalEvents += events.length;
      data.received += events.length;
      data.batches += 1;
      data.lastBatchSize = events.length;
      // WHY no set while held: set() always notifies subscribers, which means renders.
      if (isHeld(get().holds)) return;
      set({ version: get().version + 1 });
    },

    reset(snapshot, now) {
      const state = get();
      const first = state.snapshots === 0;
      // A snapshot with no live events since the previous one is not a repair. It happens
      // when React Strict Mode subscribes twice in development, or on a quiet stream.
      const isResync = !first && data.received > state.receivedAtSnapshot;
      data.feed.clear();
      data.feed.pushMany(snapshot.recent.map(toLiveEvent));
      // Only the first snapshot fills the chart: later ones would count the same events twice.
      if (first) for (const e of snapshot.recent) data.perSecond.add(Date.parse(e.occurredAt));
      // WHY loop over CHANNELS: Object.keys() would give string[] and need a cast.
      for (const channel of CHANNELS) {
        data.byChannel[channel] = snapshot.byChannel[channel] ?? 0;
      }
      data.totalEvents = snapshot.totalEvents;
      set({
        snapshots: state.snapshots + 1,
        resyncs: isResync ? state.resyncs + 1 : state.resyncs,
        lastResyncAt: isResync ? now : state.lastResyncAt,
        receivedAtSnapshot: data.received,
        // A snapshot is rare and important (it fixes a gap), so it redraws even while held.
        version: state.version + 1,
      });
    },

    setHold(reason, on) {
      const state = get();
      if (state.holds[reason] === on) return;
      const holds = { ...state.holds, [reason]: on };
      const wasHeld = isHeld(state.holds);
      const nowHeld = isHeld(holds);
      if (!wasHeld && nowHeld) {
        set({ holds, receivedAtHold: data.received, caughtUp: null });
      } else if (wasHeld && !nowHeld) {
        // Catch up: one version bump redraws everything that arrived during the hold.
        set({
          holds,
          receivedAtHold: null,
          caughtUp: data.received - (state.receivedAtHold ?? data.received),
          version: state.version + 1,
        });
      } else {
        set({ holds });
      }
    },

    countInvalid() {
      data.invalid += 1;
    },

    dismissCaughtUp() {
      set({ caughtUp: null });
    },
  }));
}

/**
 * WHAT   `connectLivePipeline`: wires socket -> parse -> batcher -> store, with a "naive mode"
 *        that skips the batcher and updates the store once per message.
 * WHY    This is the heart of the feature. Kept free of React, so a test can drive it with a
 *        fake socket and fake timers and count exactly how many store updates happen.
 * TOPIC  Real-time batching (`createBatcher` + `animationFrameScheduler`); parsing at the
 *        boundary; snapshot resync; dependency injection of time and scheduling.
 * HOW    - Subscribe to the `events` topic on the shared `RealtimeClient` (one socket for the app).
 *        - Each payload is `unknown`: parse with `CustomerEventSchema`; bad ones are counted, not thrown.
 *        - Batched mode: `batcher.push(event)`. The batcher calls `store.addMany(batch)` on the
 *          next animation frame, so 500 messages per second become at most ~60 store updates.
 *        - Naive mode: `applyNow(() => store.addMany([event]))` for every message. In the app
 *          `applyNow` is React's `flushSync`, so every message is a full synchronous render.
 *          That is the mistake this mode exists to show.
 *        - Snapshot (after connect, reconnect or a seq gap): flush what is waiting, then let
 *          the server's totals replace ours.
 * TRADE-OFF  A batch adds up to one frame (about 16 ms) of delay before an event is visible.
 *        For a dashboard that is invisible; for a game or a cursor it might not be.
 * SAY IT "Push socket messages into a buffer and flush once per animation frame; never setState per message."
 * SEE    packages/domain/src/batching/batcher.ts, apps/portal/src/shared/realtime/realtime-client.ts,
 *        apps/portal/src/features/live-dashboard/store.ts, learn/realtime/batching
 */
import { CustomerEventSchema, EVENTS_TOPIC, createBatcher, type Scheduler } from '@atlas/domain';
import { EventsSnapshotSchema } from '@atlas/domain/live-dashboard';
import type { RealtimeClient } from '@/shared/realtime/realtime-client.ts';
import { toLiveEvent, type LiveEvent, type LiveStore } from './store.ts';

/** How long the oldest event may wait before a flush. With the rAF scheduler: about one frame. */
export const BATCH_MAX_WAIT_MS = 16;
/** A batch never grows past this, even if frames stop (hidden tab): memory stays bounded. */
export const BATCH_MAX_SIZE = 1000;

export interface LivePipelineOptions {
  readonly realtime: RealtimeClient;
  readonly store: LiveStore;
  /** `animationFrameScheduler` in the app, `timeoutScheduler` with fake timers in tests. */
  readonly scheduler: Scheduler;
  /** Read on every message, so the mode can change without re-subscribing. */
  readonly isNaive: () => boolean;
  /** Runs a naive-mode update. The app passes `flushSync` to force a render per message. */
  readonly applyNow?: (update: () => void) => void;
  readonly now?: () => number;
}

/**
 * Starts the pipeline and returns a function that stops it.
 * @example
 * useEffect(() => connectLivePipeline({ realtime, store, scheduler: animationFrameScheduler, isNaive: () => false }), [realtime, store]);
 */
export function connectLivePipeline(options: LivePipelineOptions): () => void {
  const { realtime, store, scheduler, isNaive } = options;
  const applyNow = options.applyNow ?? ((update: () => void) => update());
  const now = options.now ?? Date.now;

  const batcher = createBatcher<LiveEvent>({
    scheduler,
    maxWaitMs: BATCH_MAX_WAIT_MS,
    maxSize: BATCH_MAX_SIZE,
    // ONE store update for the whole batch: this is what keeps the frame rate up.
    onFlush: (events) => store.getState().addMany(events),
  });

  const unsubscribe = realtime.subscribe(EVENTS_TOPIC, {
    onEvent(message) {
      const parsed = CustomerEventSchema.safeParse(message.payload);
      if (!parsed.success) {
        store.getState().countInvalid();
        return;
      }
      const event = toLiveEvent(parsed.data);
      if (isNaive()) {
        // Keep order: anything still waiting from batched mode goes first.
        batcher.flush();
        // PITFALL (on purpose): one store update, and in the app one forced render, per message.
        applyNow(() => store.getState().addMany([event]));
        return;
      }
      batcher.push(event);
    },
    onSnapshot(snapshot) {
      const parsed = EventsSnapshotSchema.safeParse(snapshot.data);
      if (!parsed.success) return;
      // Waiting events arrived before the snapshot; flush them so the per-second chart keeps
      // them. The snapshot then replaces the totals, which already include them.
      batcher.flush();
      store.getState().reset(parsed.data, now());
    },
  });

  return () => {
    unsubscribe();
    // PITFALL: without dispose, a pending flush could run after unmount and update a dead store.
    batcher.dispose();
  };
}

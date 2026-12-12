/**
 * WHAT   `SecondBuckets`: counts events per second in a fixed-size, time-indexed ring and
 *        answers "how many per second in the last N seconds?" with zero-filled windows.
 * WHY    The streaming chart shows a sliding 60-second window. Keeping every event for that
 *        would grow with the event rate (500/s = 30,000 objects). One counter per second is
 *        fixed memory: 120 numbers, whatever the rate.
 * TOPIC  Sliding windows; ring buffers indexed by time; time bucketing.
 * HOW    The ring has `capacity` slots. Second `s` always lives in slot `s % capacity`.
 *        A slot remembers which second it holds; when a newer second lands on it, the old
 *        count is overwritten. That is how the window "slides" with no shifting or copying.
 *        - `add(ms)`: O(1), also for late (out-of-order) events, as long as their second is
 *          still inside the ring. Older events are counted in `late` and ignored.
 *        - `window(now, 60)`: reads 60 slots, using 0 when a slot holds another second.
 *        The generic `RingBuffer` (batching module) appends at the end; it cannot update the
 *        bucket of an earlier second. A time-indexed ring can, which matters because events
 *        from one batch are not always in perfect time order.
 * TRADE-OFF  Per-second buckets lose the exact time of each event and cannot answer
 *        "distinct customers" questions. A list of raw events would, at much higher cost.
 * SAY IT "A sliding window over a stream is a ring of time buckets: slot = second mod size, fixed memory, O(1) per event."
 * SEE    packages/domain/src/batching/ring-buffer.ts, apps/portal/src/features/live-dashboard/store.ts
 */

interface Slot {
  /** Start of the second this slot holds (epoch ms), or NaN when empty. */
  t: number;
  count: number;
}

const SECOND = 1000;

/** Start of the UTC second that contains `ms`. @example secondOf(1_500) // 1_000 */
export function secondOf(ms: number): number {
  return Math.floor(ms / SECOND) * SECOND;
}

export class SecondBuckets {
  private readonly slots: Slot[];
  /** Newest second seen (epoch ms), or -Infinity before the first event. */
  private newest = Number.NEGATIVE_INFINITY;
  /** Events that arrived too late to fit in the ring. */
  late = 0;
  /** Grows on every change, like `RingBuffer.version`, so callers can skip work when nothing changed. */
  version = 0;

  /**
   * @param capacity How many seconds to remember. Must be at least the widest window you ask for.
   * @example const buckets = new SecondBuckets(120);
   */
  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError('SecondBuckets capacity must be a positive integer');
    }
    this.slots = Array.from({ length: capacity }, () => ({ t: Number.NaN, count: 0 }));
  }

  private slotFor(t: number): Slot | undefined {
    // WHY the double modulo: it keeps the index positive for times before 1970 (negative ms).
    const index = (((t / SECOND) % this.capacity) + this.capacity) % this.capacity;
    return this.slots[index];
  }

  /**
   * Counts `count` events at time `ms` (epoch milliseconds).
   * @example buckets.add(Date.parse(event.occurredAt));
   */
  add(ms: number, count = 1): void {
    const t = secondOf(ms);
    this.version++;
    if (t <= this.newest - this.capacity * SECOND) {
      this.late += count;
      return;
    }
    if (t > this.newest) this.newest = t;
    const slot = this.slotFor(t);
    if (!slot) return;
    if (slot.t === t) {
      // WHY mutate: slots are private to this class; allocating per event would create garbage.
      slot.count += count;
    } else {
      // The slot held an older second (now outside the window): reuse it.
      slot.t = t;
      slot.count = count;
    }
  }

  private countAt(t: number): number {
    const slot = this.slotFor(t);
    return slot?.t === t ? slot.count : 0;
  }

  /**
   * Counts per second for the `seconds` seconds that end with the second of `nowMs`,
   * oldest first, with 0 for seconds without events.
   * @example buckets.window(Date.now(), 60); // 60 points [t, count]
   */
  window(nowMs: number, seconds: number): [number, number][] {
    const end = secondOf(nowMs);
    const out: [number, number][] = [];
    for (let t = end - (seconds - 1) * SECOND; t <= end; t += SECOND) out.push([t, this.countAt(t)]);
    return out;
  }

  /**
   * Average events per second over the `seconds` full seconds before the second of `nowMs`,
   * optionally shifted back by `offsetSeconds` (to compare with the previous period).
   * WHY skip the current second: it is still filling, so including it makes the rate dip.
   * @example buckets.ratePerSecond(Date.now(), 10); // e.g. 19.8
   */
  ratePerSecond(nowMs: number, seconds: number, offsetSeconds = 0): number {
    const end = secondOf(nowMs) - offsetSeconds * SECOND; // exclusive
    let sum = 0;
    for (let t = end - seconds * SECOND; t < end; t += SECOND) sum += this.countAt(t);
    return sum / seconds;
  }

  /** Forgets everything. @example buckets.clear() */
  clear(): void {
    for (const slot of this.slots) {
      slot.t = Number.NaN;
      slot.count = 0;
    }
    this.newest = Number.NEGATIVE_INFINITY;
    this.late = 0;
    this.version++;
  }
}

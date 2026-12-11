/**
 * WHAT   `RingBuffer<T>`: a fixed-size list that overwrites the oldest item when full.
 * WHY    A live chart only needs the last N points. An ever-growing array leaks memory, and
 *        `array.shift()` on every message is O(n).
 * TOPIC  Data structures: circular buffer; performance.
 * HOW    One pre-sized array and a `start` index. Pushing writes at `(start + size) % capacity`.
 *        When full, it overwrites the slot at `start` and moves `start` forward.
 *        `version` grows on every change so React selectors can detect updates cheaply.
 * TRADE-OFF  Old data is lost on purpose. Reading in order needs a copy (`toArray`).
 * SAY IT "A ring buffer gives O(1) push with a hard memory limit, ideal for sliding windows."
 * SEE    learn/realtime/batching, apps/portal/src/features/live-dashboard
 */

export class RingBuffer<T> {
  private readonly items: (T | undefined)[];
  private start = 0;
  private count = 0;
  /** Grows by one on every change; cheap "did it change?" check for selectors. */
  version = 0;

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError('RingBuffer capacity must be a positive integer');
    }
    this.items = new Array<T | undefined>(capacity);
  }

  get size(): number {
    return this.count;
  }

  /**
   * Adds one item; drops the oldest when full.
   * @example
   * buffer.push(event);
   */
  push(item: T): void {
    const index = (this.start + this.count) % this.capacity;
    this.items[index] = item;
    if (this.count < this.capacity) this.count++;
    else this.start = (this.start + 1) % this.capacity;
    this.version++;
  }

  /** Adds many items in order. @example buffer.pushMany(batch) */
  pushMany(items: Iterable<T>): void {
    for (const item of items) this.push(item);
  }

  /** Item at position i, where 0 is the oldest. @example buffer.at(0) */
  at(i: number): T | undefined {
    if (i < 0 || i >= this.count) return undefined;
    return this.items[(this.start + i) % this.capacity];
  }

  /** Copies the items, oldest first. @example const points = buffer.toArray() */
  toArray(): T[] {
    const out: T[] = [];
    for (let i = 0; i < this.count; i++) {
      const item = this.at(i);
      if (item !== undefined) out.push(item);
    }
    return out;
  }

  /** The newest n items, oldest first. @example buffer.last(10) */
  last(n: number): T[] {
    const all = this.toArray();
    return all.slice(Math.max(0, all.length - n));
  }

  /** Removes everything. @example buffer.clear() */
  clear(): void {
    this.items.fill(undefined);
    this.start = 0;
    this.count = 0;
    this.version++;
  }
}

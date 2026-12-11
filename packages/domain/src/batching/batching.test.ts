/**
 * WHAT   Unit tests for the batcher, the ring buffer and the manual scheduler.
 * TOPIC  Testing: time-based code with an injected scheduler.
 */
import { describe, expect, it, vi } from 'vitest';
import { createBatcher } from './batcher.ts';
import { RingBuffer } from './ring-buffer.ts';
import { createManualScheduler } from './scheduler.ts';

describe('createBatcher', () => {
  it('flushes after maxWaitMs with all waiting items', () => {
    const scheduler = createManualScheduler();
    const onFlush = vi.fn<(items: number[]) => void>();
    const b = createBatcher({ onFlush, scheduler, maxWaitMs: 100 });
    b.push(1);
    b.push(2);
    scheduler.advance(99);
    expect(onFlush).not.toHaveBeenCalled();
    scheduler.advance(1);
    expect(onFlush).toHaveBeenCalledWith([1, 2]);
    expect(b.size()).toBe(0);
  });

  it('flushes immediately when maxSize is reached', () => {
    const scheduler = createManualScheduler();
    const onFlush = vi.fn<(items: number[]) => void>();
    const b = createBatcher({ onFlush, scheduler, maxSize: 3 });
    [1, 2, 3, 4].forEach((n) => {
      b.push(n);
    });
    expect(onFlush).toHaveBeenCalledTimes(1);
    expect(onFlush).toHaveBeenCalledWith([1, 2, 3]);
    scheduler.advance(1000);
    expect(onFlush).toHaveBeenLastCalledWith([4]);
  });

  it('does nothing on flush when empty, and dispose drops items', () => {
    const scheduler = createManualScheduler();
    const onFlush = vi.fn<(items: number[]) => void>();
    const b = createBatcher({ onFlush, scheduler });
    b.flush();
    b.push(1);
    b.dispose();
    scheduler.advance(1000);
    expect(onFlush).not.toHaveBeenCalled();
  });
});

describe('RingBuffer', () => {
  it('keeps the newest items when full', () => {
    const r = new RingBuffer<number>(3);
    r.pushMany([1, 2, 3, 4, 5]);
    expect(r.toArray()).toEqual([3, 4, 5]);
    expect(r.size).toBe(3);
    expect(r.at(0)).toBe(3);
    expect(r.at(3)).toBeUndefined();
    expect(r.last(2)).toEqual([4, 5]);
  });

  it('bumps version on every change and clears', () => {
    const r = new RingBuffer<string>(2);
    const v0 = r.version;
    r.push('a');
    expect(r.version).toBe(v0 + 1);
    r.clear();
    expect(r.size).toBe(0);
    expect(r.toArray()).toEqual([]);
  });

  it('rejects a bad capacity', () => {
    expect(() => new RingBuffer(0)).toThrow(RangeError);
  });
});

describe('createManualScheduler', () => {
  it('runs tasks in time order and supports cancel', () => {
    const s = createManualScheduler();
    const log: string[] = [];
    s.schedule(() => log.push('b'), 20);
    s.schedule(() => log.push('a'), 10);
    const cancel = s.schedule(() => log.push('x'), 15);
    cancel();
    s.advance(30);
    expect(log).toEqual(['a', 'b']);
    expect(s.now()).toBe(30);
  });
});

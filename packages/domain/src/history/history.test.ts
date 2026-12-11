/**
 * WHAT   Unit tests for the undo/redo history.
 * TOPIC  Testing: pure functions with an injected clock.
 * HOW    The clock is a variable we move by hand, so coalescing is tested without fake timers.
 */
import { describe, expect, it } from 'vitest';
import { createHistory, type Command } from './history.ts';

const add = (n: number, coalesceKey?: string): Command<number> => ({
  label: `add ${String(n)}`,
  apply: (s) => s + n,
  revert: (s) => s - n,
  ...(coalesceKey === undefined ? {} : { coalesceKey }),
});

describe('createHistory', () => {
  it('executes, undoes and redoes', () => {
    const h = createHistory<number>();
    let s = h.execute(0, add(1));
    s = h.execute(s, add(2));
    expect(s).toBe(3);
    s = h.undo(s);
    expect(s).toBe(1);
    s = h.redo(s);
    expect(s).toBe(3);
  });

  it('returns the same state when there is nothing to undo or redo', () => {
    const h = createHistory<number>();
    expect(h.undo(5)).toBe(5);
    expect(h.redo(5)).toBe(5);
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);
  });

  it('clears the redo stack after a new command', () => {
    const h = createHistory<number>();
    let s = h.execute(0, add(1));
    s = h.undo(s);
    expect(h.canRedo()).toBe(true);
    s = h.execute(s, add(5));
    expect(h.canRedo()).toBe(false);
    expect(s).toBe(5);
  });

  it('keeps at most maxDepth steps', () => {
    const h = createHistory<number>({ maxDepth: 2 });
    let s = 0;
    for (let i = 0; i < 5; i++) s = h.execute(s, add(1));
    expect(h.undoLabels()).toHaveLength(2);
    s = h.undo(h.undo(s));
    expect(s).toBe(3);
    expect(h.canUndo()).toBe(false);
  });

  it('coalesces commands with the same key inside the window', () => {
    let time = 0;
    const h = createHistory<number>({ coalesceWindowMs: 100, now: () => time });
    let s = h.execute(0, add(1, 'drag'));
    time = 50;
    s = h.execute(s, add(1, 'drag'));
    time = 90;
    s = h.execute(s, add(1, 'drag'));
    expect(s).toBe(3);
    expect(h.undoLabels()).toHaveLength(1);
    expect(h.undo(s)).toBe(0);
  });

  it('does not coalesce outside the window or after breakCoalescing', () => {
    let time = 0;
    const h = createHistory<number>({ coalesceWindowMs: 100, now: () => time });
    let s = h.execute(0, add(1, 'drag'));
    time = 500;
    s = h.execute(s, add(1, 'drag'));
    h.breakCoalescing();
    time = 510;
    s = h.execute(s, add(1, 'drag'));
    expect(h.undoLabels()).toHaveLength(3);
    expect(s).toBe(3);
  });
});

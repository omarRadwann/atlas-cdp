/**
 * WHAT   Tests for the force-layout worker: the message protocol (pack, unpack, guards) and
 *        the layout engine that runs inside the worker.
 * WHY    A worker is hard to test directly (jsdom has no Worker). So the engine takes its
 *        transport (`post`) and its clock (`schedule`) as arguments, and the test drives
 *        both by hand. That proves the protocol: positions arrive for the right run, stale
 *        messages are ignored, `stop` really stops, and every run ends with `done`.
 * TOPIC  Web Workers; dependency injection for testability; deterministic async tests.
 * HOW    `schedule` pushes into an array; `drain` runs the queue until it is empty.
 * TRADE-OFF  The real `postMessage` (structured clone, transfer) is not exercised here; the
 *        worker entry file is two lines on purpose so little is left untested.
 * SAY IT "I inject the transport and the scheduler, so the worker logic is a plain object in tests."
 * SEE    ../worker/protocol.ts, ../worker/layout-engine.ts, ../worker/force-layout.worker.ts
 */
import { describe, expect, it } from 'vitest';
import { createLayoutEngine, MAX_TICKS } from '../worker/layout-engine.ts';
import {
  isFromWorkerMessage,
  isToWorkerMessage,
  packLinks,
  unpackLinks,
  type FromWorkerMessage,
} from '../worker/protocol.ts';

const LINKS = [
  { source: 0, target: 1, confidence: 0.9 },
  { source: 1, target: 2, confidence: 0.5 },
  { source: 2, target: 3, confidence: 0.75 },
];

/** An engine with a hand-cranked scheduler and a message log. */
function harness() {
  const queue: (() => void)[] = [];
  const sent: FromWorkerMessage[] = [];
  const transfers: Transferable[][] = [];
  const engine = createLayoutEngine({
    post: (message, transfer) => {
      sent.push(message);
      transfers.push(transfer);
    },
    schedule: (fn) => {
      queue.push(fn);
      return () => {
        const at = queue.indexOf(fn);
        if (at >= 0) queue.splice(at, 1);
      };
    },
  });
  const runOne = () => queue.shift()?.();
  const drain = (limit = 10_000) => {
    for (let i = 0; i < limit && queue.length > 0; i++) runOne();
  };
  return { engine, queue, sent, transfers, runOne, drain };
}

describe('worker protocol', () => {
  it('packs links into one typed array and back', () => {
    const packed = packLinks(LINKS);
    expect(packed).toBeInstanceOf(Float32Array);
    expect(packed.length).toBe(LINKS.length * 3);
    const back = unpackLinks(packed);
    expect(back.map((l) => [l.source, l.target])).toEqual(LINKS.map((l) => [l.source, l.target]));
    back.forEach((link, i) => expect(link.confidence).toBeCloseTo(LINKS[i]?.confidence ?? 0));
  });

  it('accepts only well-formed messages', () => {
    expect(
      isToWorkerMessage({ type: 'start', runId: 1, nodeCount: 2, links: new Float32Array(0), ticksPerMessage: 3 }),
    ).toBe(true);
    expect(isToWorkerMessage({ type: 'stop', runId: 1 })).toBe(true);
    expect(isToWorkerMessage({ type: 'start', runId: 1 })).toBe(false);
    expect(isToWorkerMessage({ type: 'explode' })).toBe(false);
    expect(isToWorkerMessage(null)).toBe(false);
    expect(isFromWorkerMessage({ type: 'done', runId: 1, tick: 10 })).toBe(true);
    expect(isFromWorkerMessage({ type: 'positions', runId: 1 })).toBe(false);
  });
});

describe('layout engine', () => {
  const start = (runId: number) => ({
    type: 'start',
    runId,
    nodeCount: 4,
    links: packLinks(LINKS),
    ticksPerMessage: 10,
  });

  it('streams positions for the run, then says done', () => {
    const h = harness();
    h.engine.handle(start(7));
    h.drain();
    const positions = h.sent.filter((m) => m.type === 'positions');
    expect(positions.length).toBeGreaterThan(1);
    for (const message of positions) {
      expect(message.runId).toBe(7);
      expect(message.positions.length).toBe(8);
      expect([...message.positions].every(Number.isFinite)).toBe(true);
    }
    const last = h.sent.at(-1);
    expect(last?.type).toBe('done');
    expect(last?.type === 'done' ? last.tick : 0).toBeLessThanOrEqual(MAX_TICKS);
  });

  it('transfers each positions buffer instead of copying it', () => {
    const h = harness();
    h.engine.handle(start(1));
    h.runOne();
    const first = h.sent[0];
    expect(first?.type).toBe('positions');
    if (first?.type === 'positions') expect(h.transfers[0]).toEqual([first.positions.buffer]);
  });

  it('stop halts the run; a stop for an old run is ignored', () => {
    const h = harness();
    h.engine.handle(start(1));
    h.runOne();
    h.engine.handle(start(2)); // a new graph arrives: run 2 replaces run 1
    h.engine.handle({ type: 'stop', runId: 1 }); // late stop for run 1
    expect(h.queue.length).toBe(1); // run 2 is still scheduled
    h.engine.handle({ type: 'stop', runId: 2 });
    expect(h.queue.length).toBe(0);
  });

  it('reheat restarts a finished run', () => {
    const h = harness();
    h.engine.handle(start(3));
    h.drain();
    const before = h.sent.length;
    h.engine.handle({ type: 'reheat', runId: 3 });
    h.drain();
    expect(h.sent.length).toBeGreaterThan(before);
    expect(h.sent.at(-1)?.type).toBe('done');
  });

  it('ignores malformed messages', () => {
    const h = harness();
    h.engine.handle({ type: 'start', runId: 1 });
    h.engine.handle('hello');
    expect(h.queue.length).toBe(0);
    expect(h.sent).toEqual([]);
  });

  it('dispose cancels the pending step', () => {
    const h = harness();
    h.engine.handle(start(1));
    h.engine.dispose();
    expect(h.queue.length).toBe(0);
  });
});

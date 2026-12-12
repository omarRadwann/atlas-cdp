/**
 * WHAT   The message protocol between the page and the force-layout Web Worker.
 * WHY    A worker shares no memory with the page; they only exchange messages. A typed,
 *        checked protocol stops "it posted the wrong shape" bugs at the boundary.
 * TOPIC  Web Workers: postMessage, structured clone vs transferable objects;
 *        discriminated unions for messages; type guards for `unknown` data; run ids
 *        against stale messages (the same race as an out-of-date fetch).
 * HOW    - Page -> worker: `start` (graph as typed arrays), `stop`, `reheat`.
 *        - Worker -> page: `positions` (a Float32Array, TRANSFERRED, not copied), `done`, `error`.
 *        - Every message has a `runId`. When the page starts a new layout (new graph), it
 *          bumps the id and ignores late messages from the old run.
 *        - Links travel as one Float32Array of [source, target, confidence] triples.
 * TRADE-OFF  Transferring a buffer is zero-copy, but the sender loses it (its length becomes
 *        0). So the worker allocates a new positions array for every message. A
 *        SharedArrayBuffer avoids that, but needs cross-origin isolation headers that
 *        GitHub Pages cannot set.
 * SAY IT "Workers talk in messages; we transfer typed arrays and tag each run to drop stale results."
 * SEE    apps/portal/src/features/identity-graph/worker/layout-engine.ts, learn/performance/web-workers
 */
import type { LayoutLink } from '../layout/types.ts';

export type ToWorkerMessage =
  | {
      readonly type: 'start';
      readonly runId: number;
      readonly nodeCount: number;
      /** [source, target, confidence] triples. */
      readonly links: Float32Array;
      /** Simulation ticks between two `positions` messages. */
      readonly ticksPerMessage: number;
    }
  | { readonly type: 'stop'; readonly runId: number }
  | { readonly type: 'reheat'; readonly runId: number };

export type FromWorkerMessage =
  | {
      readonly type: 'positions';
      readonly runId: number;
      /** [x0, y0, x1, y1, ...] in node order. */
      readonly positions: Float32Array;
      /** Simulation "temperature": 1 = moving a lot, near 0 = settled. */
      readonly alpha: number;
      readonly tick: number;
    }
  | { readonly type: 'done'; readonly runId: number; readonly tick: number }
  | { readonly type: 'error'; readonly runId: number; readonly message: string };

/**
 * Packs links into one transferable typed array.
 * @example const packed = packLinks(graph.links);
 */
export function packLinks(links: readonly LayoutLink[]): Float32Array {
  const packed = new Float32Array(links.length * 3);
  links.forEach((link, i) => {
    packed[i * 3] = link.source;
    packed[i * 3 + 1] = link.target;
    packed[i * 3 + 2] = link.confidence;
  });
  return packed;
}

/**
 * Reverses `packLinks`.
 * @example const links = unpackLinks(message.links);
 */
export function unpackLinks(packed: Float32Array): LayoutLink[] {
  const links: LayoutLink[] = [];
  for (let i = 0; i + 2 < packed.length; i += 3) {
    links.push({ source: packed[i] ?? 0, target: packed[i + 1] ?? 0, confidence: packed[i + 2] ?? 0 });
  }
  return links;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Type guard for messages the worker receives (`event.data` is `unknown`).
 * @example if (isToWorkerMessage(event.data)) engine.handle(event.data);
 */
export function isToWorkerMessage(value: unknown): value is ToWorkerMessage {
  if (!isRecord(value) || typeof value.runId !== 'number') return false;
  switch (value.type) {
    case 'start':
      return (
        typeof value.nodeCount === 'number' &&
        value.links instanceof Float32Array &&
        typeof value.ticksPerMessage === 'number'
      );
    case 'stop':
    case 'reheat':
      return true;
    default:
      return false;
  }
}

/**
 * Type guard for messages the page receives from the worker.
 * @example worker.onmessage = (e) => { if (isFromWorkerMessage(e.data)) handle(e.data); };
 */
export function isFromWorkerMessage(value: unknown): value is FromWorkerMessage {
  if (!isRecord(value) || typeof value.runId !== 'number') return false;
  switch (value.type) {
    case 'positions':
      return (
        value.positions instanceof Float32Array && typeof value.alpha === 'number' && typeof value.tick === 'number'
      );
    case 'done':
      return typeof value.tick === 'number';
    case 'error':
      return typeof value.message === 'string';
    default:
      return false;
  }
}

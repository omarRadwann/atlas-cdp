/**
 * WHAT   The force-layout engine that runs inside the Web Worker (or on the main thread as a
 *        fallback). It answers protocol messages and streams positions back.
 * WHY    5,000 nodes x 300 ticks of force simulation takes long enough to freeze the page if
 *        it runs on the main thread. In a worker, the page stays responsive while the layout
 *        settles, and the user sees it settle live.
 * TOPIC  Web Workers; dependency injection (post and schedule are passed in, so the same
 *        code runs in a worker, on the main thread and in a unit test); cooperative scheduling.
 * HOW    `start` builds a STOPPED d3-force simulation, then runs a loop: do N ticks, post a
 *        copy of the positions, schedule the next step. It stops when the simulation cools
 *        (alpha < alphaMin) or after MAX_TICKS. `stop` cancels the loop; `reheat` warms the
 *        simulation and resumes it. Any exception becomes an `error` message.
 * TRADE-OFF  Posting positions every few ticks costs a copy and a message each time; posting
 *        only at the end would be cheaper but the user would stare at a spinner.
 * SAY IT "The worker runs the physics in small steps and streams positions; the page only draws."
 * SEE    apps/portal/src/features/identity-graph/worker/protocol.ts, apps/portal/src/features/identity-graph/layout/force.ts
 */
import type { Simulation } from 'd3-force';
import { createForceSimulation, readPositions, type ForceNode } from '../layout/force.ts';
import { isToWorkerMessage, unpackLinks, type FromWorkerMessage } from './protocol.ts';

/** Safety limit: never run forever, even if the simulation does not cool down. */
export const MAX_TICKS = 600;

export interface LayoutEngineDeps {
  /** Sends a message to the page. `transfer` lists buffers to move instead of copy. */
  post(message: FromWorkerMessage, transfer: Transferable[]): void;
  /** Runs `fn` later (setTimeout in the worker, a manual queue in tests). Returns a cancel function. */
  schedule(fn: () => void): () => void;
}

export interface LayoutEngine {
  /** Handles one incoming message; unknown shapes are ignored. */
  handle(message: unknown): void;
  /** Stops any run and drops the simulation (the worker equivalent is `terminate()`). */
  dispose(): void;
}

/**
 * Creates a layout engine bound to a transport.
 * @example
 * const engine = createLayoutEngine({ post: (m, t) => postMessage(m, t), schedule: (fn) => { const id = setTimeout(fn); return () => clearTimeout(id); } });
 * onmessage = (e) => engine.handle(e.data);
 */
export function createLayoutEngine(deps: LayoutEngineDeps): LayoutEngine {
  let simulation: Simulation<ForceNode, undefined> | null = null;
  let runId = -1;
  let tick = 0;
  let ticksPerMessage = 3;
  let cancel: (() => void) | null = null;

  const halt = () => {
    cancel?.();
    cancel = null;
  };

  const step = () => {
    cancel = null;
    const sim = simulation;
    if (!sim) return;
    try {
      sim.tick(ticksPerMessage);
      tick += ticksPerMessage;
      // WHY a new array each time: the buffer is transferred, so we cannot reuse it.
      const positions = readPositions(sim.nodes(), new Float32Array(sim.nodes().length * 2));
      deps.post({ type: 'positions', runId, positions, alpha: sim.alpha(), tick }, [positions.buffer]);
      if (sim.alpha() < sim.alphaMin() || tick >= MAX_TICKS) {
        deps.post({ type: 'done', runId, tick }, []);
        return;
      }
      cancel = deps.schedule(step);
    } catch (error) {
      deps.post({ type: 'error', runId, message: error instanceof Error ? error.message : String(error) }, []);
    }
  };

  return {
    dispose() {
      halt();
      simulation = null;
    },
    handle(message) {
      if (!isToWorkerMessage(message)) return;
      switch (message.type) {
        case 'start':
          halt();
          runId = message.runId;
          tick = 0;
          ticksPerMessage = Math.max(1, Math.floor(message.ticksPerMessage));
          try {
            simulation = createForceSimulation({
              nodeCount: message.nodeCount,
              links: unpackLinks(message.links),
              spacing: 'dots',
            });
          } catch (error) {
            simulation = null;
            deps.post({ type: 'error', runId, message: error instanceof Error ? error.message : String(error) }, []);
            return;
          }
          cancel = deps.schedule(step);
          return;
        case 'stop':
          // PITFALL: ignore a stop meant for an old run, or a late stop would kill the new layout.
          if (message.runId === runId) halt();
          return;
        case 'reheat':
          if (message.runId !== runId || !simulation) return;
          halt();
          simulation.alpha(0.5);
          tick = 0;
          cancel = deps.schedule(step);
          return;
      }
    },
  };
}

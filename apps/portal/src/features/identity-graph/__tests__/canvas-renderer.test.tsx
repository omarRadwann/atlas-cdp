/**
 * WHAT   Component test for the canvas renderer: it still draws after Strict Mode's
 *        mount -> unmount -> mount, and after a real unmount and a fresh mount.
 * WHY    A real bug: the cleanup cancelled the scheduled animation frame but left its id in
 *        `frameRef`. `invalidate()` only schedules when the ref is empty, so after Strict Mode's
 *        double mount no frame was ever drawn and the canvas stayed blank in development.
 * TOPIC  Testing effects and cleanup; React Strict Mode; requestAnimationFrame in tests.
 * HOW    jsdom has no 2D context and no layout, so we stub three things: `getContext` returns a
 *        recording fake, `getBoundingClientRect` returns a real size, and `requestAnimationFrame`
 *        runs callbacks on a short timer. "Drawing happened" means `onStats` was called (the
 *        renderer reports after every frame it draws).
 * TRADE-OFF  We check that a frame was drawn, not what the pixels look like. The Playwright spec
 *        checks the real canvas in a real browser.
 * SAY IT "Strict Mode runs cleanup between two mounts; a test under <StrictMode> catches refs that
 *        cleanup forgot to reset."
 * SEE    ../renderers/canvas/CanvasRenderer.tsx, learn/react-internals/strict-mode
 */
import { render, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RenderGraph, RenderNode } from '../model/render-graph.ts';
import { CanvasRenderer } from '../renderers/canvas/CanvasRenderer.tsx';
import type { RendererStats } from '../renderers/types.ts';

/** A 2D context stand-in: every method is a no-op, `measureText` returns a width. */
function fakeContext(): CanvasRenderingContext2D {
  const target: Record<string | symbol, unknown> = {};
  const handler: ProxyHandler<Record<string | symbol, unknown>> = {
    get: (store, key) => {
      if (key in store) return store[key];
      if (key === 'measureText') return () => ({ width: 10 });
      return () => undefined;
    },
    set: (store, key, value: unknown) => {
      store[key] = value;
      return true;
    },
  };
  // WHY a cast: a Proxy of a plain record has no CanvasRenderingContext2D type; the renderer only
  // calls methods and sets style fields, which the proxy accepts.
  return new Proxy(target, handler) as unknown as CanvasRenderingContext2D;
}

function smallGraph(): { graph: RenderGraph; positions: Float32Array } {
  const nodes: RenderNode[] = [
    { id: 'a', type: 'email', label: 'a' },
    { id: 'b', type: 'phone', label: 'b' },
  ];
  return {
    graph: {
      nodes,
      links: [{ source: 0, target: 1, confidence: 0.9 }],
      indexOf: new Map([
        ['a', 0],
        ['b', 1],
      ]),
    },
    positions: new Float32Array([0, 0, 50, 50]),
  };
}

beforeEach(() => {
  // The renderer only asks for '2d', so every call gets the fake 2D context.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext());
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 300));
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    Number(setTimeout(() => callback(performance.now()), 1)),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    clearTimeout(id);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('CanvasRenderer drawing lifecycle', () => {
  it('draws under <StrictMode> (mount -> unmount -> mount)', async () => {
    const { graph, positions } = smallGraph();
    const onStats = vi.fn<(stats: RendererStats) => void>();
    render(
      <StrictMode>
        <CanvasRenderer
          graph={graph}
          positions={positions}
          selectedId={null}
          onSelect={() => undefined}
          label="Graph"
          onStats={onStats}
        />
      </StrictMode>,
    );
    await waitFor(() => {
      expect(onStats).toHaveBeenCalled();
    });
    expect(onStats.mock.lastCall?.[0].nodesDrawn).toBe(2);
  });

  it('draws again after a real unmount and a new mount', async () => {
    const { graph, positions } = smallGraph();
    const first = vi.fn<(stats: RendererStats) => void>();
    const view = render(
      <CanvasRenderer
        graph={graph}
        positions={positions}
        selectedId={null}
        onSelect={() => undefined}
        label="Graph"
        onStats={first}
      />,
    );
    view.unmount();
    const second = vi.fn<(stats: RendererStats) => void>();
    render(
      <CanvasRenderer
        graph={graph}
        positions={positions}
        selectedId={null}
        onSelect={() => undefined}
        label="Graph"
        onStats={second}
      />,
    );
    await waitFor(() => {
      expect(second).toHaveBeenCalled();
    });
    // The first instance was unmounted before its frame ran, so it never drew.
    expect(first).not.toHaveBeenCalled();
  });
});

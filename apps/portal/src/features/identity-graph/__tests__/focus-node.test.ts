/**
 * WHAT   Tests for `resolveFocusTarget` and `useFocusNode` (the "focus this node" request).
 * WHY    The old code tried a focus request once and dropped it when the node had no position
 *        yet (just after an expand, or before the first layout tick). These tests pin the fix:
 *        the request waits, then fires exactly once.
 * TOPIC  Testing a hook with `renderHook` and `rerender`; testing the pure part separately.
 * HOW    Build a tiny graph, render the hook with "not ready" inputs, check nothing happened,
 *        then rerender with ready inputs and check one camera move.
 * TRADE-OFF  We do not mount React Flow or a canvas here; the renderers only pass their own
 *        `ready` flag and camera function. A Playwright test would cover the real camera.
 * SAY IT "Test the pure rule first, then test the hook's timing with rerender."
 * SEE    ../hooks/useFocusNode.ts
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { resolveFocusTarget, useFocusNode, type UseFocusNodeOptions } from '../hooks/useFocusNode.ts';
import type { RenderGraph, RenderNode } from '../model/render-graph.ts';

function graphOf(count: number): RenderGraph {
  const nodes: RenderNode[] = Array.from({ length: count }, (_, i) => ({
    id: `n${String(i)}`,
    type: 'email',
    label: `node ${String(i)}`,
  }));
  return { nodes, links: [], indexOf: new Map(nodes.map((node, i) => [node.id, i])) };
}

function positionsOf(count: number): Float32Array {
  const positions = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) positions[i * 2] = i * 10;
  return positions;
}

describe('resolveFocusTarget', () => {
  it('returns the index when the node exists and has a position', () => {
    expect(resolveFocusTarget({ id: 'n2', nonce: 1 }, graphOf(3), positionsOf(3))).toBe(2);
  });

  it('returns null for an unknown id', () => {
    expect(resolveFocusTarget({ id: 'missing', nonce: 1 }, graphOf(3), positionsOf(3))).toBeNull();
  });

  it('returns null when the node has no position yet (positions array too short)', () => {
    // After an expand: the graph has 4 nodes, the layout still has 3.
    expect(resolveFocusTarget({ id: 'n3', nonce: 1 }, graphOf(4), positionsOf(3))).toBeNull();
    // Before the first layout tick: no positions at all.
    expect(resolveFocusTarget({ id: 'n0', nonce: 1 }, graphOf(1), new Float32Array(0))).toBeNull();
  });

  it('returns null for a position that is not a finite number', () => {
    expect(resolveFocusTarget({ id: 'n0', nonce: 1 }, graphOf(1), new Float32Array([Number.NaN, 0]))).toBeNull();
  });
});

describe('useFocusNode', () => {
  it('keeps a request pending until the node has a position, then focuses it once', () => {
    const onFocus = vi.fn<(index: number) => void>();
    const request = { id: 'n3', nonce: 1 };
    const initial: UseFocusNodeOptions = {
      request,
      graph: graphOf(4),
      positions: positionsOf(3),
      ready: true,
      onFocus,
    };
    const { rerender } = renderHook(
      (props: UseFocusNodeOptions) => {
        useFocusNode(props);
      },
      { initialProps: initial },
    );
    expect(onFocus).not.toHaveBeenCalled();

    // The layout catches up: now node n3 has a position.
    rerender({ ...initial, positions: positionsOf(4) });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenLastCalledWith(3);

    // More layout ticks must not pull the camera back to the node.
    rerender({ ...initial, positions: positionsOf(4) });
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it('waits for the renderer to be ready (measured) before moving the camera', () => {
    const onFocus = vi.fn<(index: number) => void>();
    const initial: UseFocusNodeOptions = {
      request: { id: 'n1', nonce: 1 },
      graph: graphOf(2),
      positions: positionsOf(2),
      ready: false,
      onFocus,
    };
    const { rerender } = renderHook(
      (props: UseFocusNodeOptions) => {
        useFocusNode(props);
      },
      { initialProps: initial },
    );
    expect(onFocus).not.toHaveBeenCalled();

    rerender({ ...initial, ready: true });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenLastCalledWith(1);
  });

  it('handles a new request (new nonce) for the same node again', () => {
    const onFocus = vi.fn<(index: number) => void>();
    const initial: UseFocusNodeOptions = {
      request: { id: 'n0', nonce: 1 },
      graph: graphOf(2),
      positions: positionsOf(2),
      ready: true,
      onFocus,
    };
    const { rerender } = renderHook(
      (props: UseFocusNodeOptions) => {
        useFocusNode(props);
      },
      { initialProps: initial },
    );
    expect(onFocus).toHaveBeenCalledTimes(1);

    rerender({ ...initial, request: { id: 'n0', nonce: 2 } });
    expect(onFocus).toHaveBeenCalledTimes(2);
  });

  it('does nothing without a request', () => {
    const onFocus = vi.fn<(index: number) => void>();
    renderHook(() => {
      useFocusNode({ request: null, graph: graphOf(2), positions: positionsOf(2), ready: true, onFocus });
    });
    expect(onFocus).not.toHaveBeenCalled();
  });
});

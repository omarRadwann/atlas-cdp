/**
 * WHAT   Unit tests for the canvas renderer's pure parts: quadtree hit testing, the camera
 *        maths, and `planFrame` (viewport culling and level of detail).
 * WHY    The canvas itself cannot be checked in jsdom (no 2D context), so every decision the
 *        renderer makes lives in pure functions that we CAN test: which node is under the
 *        mouse, what is on screen, and how much detail to draw.
 * TOPIC  Testing: keep the logic pure so the hard-to-test layer (pixels) stays thin.
 * HOW    Small hand-made position arrays; one camera per case.
 * TRADE-OFF  We test the plan, not the pixels. A wrong colour would not fail here; a wrong
 *        culling rule would.
 * SAY IT "I can't unit-test pixels, so the renderer's decisions are pure functions I can test."
 * SEE    ../renderers/canvas/hit-test.ts, ../renderers/canvas/camera.ts, ../renderers/canvas/draw.ts
 */
import { describe, expect, it } from 'vitest';
import type { RenderGraph, RenderNode } from '../model/render-graph.ts';
import {
  centreOn,
  fitPositions,
  panBy,
  screenToWorld,
  visibleWorldRect,
  worldToScreen,
  zoomAt,
  ZOOM_LIMITS,
  type Camera,
} from '../renderers/canvas/camera.ts';
import { LABEL_ZOOM, MAX_LABELS, planFrame, SHAPE_ZOOM } from '../renderers/canvas/draw.ts';
import { buildNodeIndex, hitTest } from '../renderers/canvas/hit-test.ts';

/** A graph of `count` email nodes in a row along x (0, 10, 20, ...), linked as a chain. */
function rowGraph(count: number): { graph: RenderGraph; positions: Float32Array } {
  const nodes: RenderNode[] = Array.from({ length: count }, (_, i) => ({
    id: `n${String(i)}`,
    type: 'email',
    label: `node ${String(i)}`,
  }));
  const links = nodes.slice(1).map((_, i) => ({ source: i, target: i + 1, confidence: 0.9 }));
  const positions = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) positions[i * 2] = i * 10;
  return { graph: { nodes, links, indexOf: new Map(nodes.map((n, i) => [n.id, i])) }, positions };
}

describe('hitTest (quadtree)', () => {
  const positions = new Float32Array([0, 0, 100, 0, 0, 100, 50, 50]);
  const tree = buildNodeIndex(positions, 4);

  it('finds the nearest node inside the radius', () => {
    expect(hitTest(tree, 2, 1, 5)).toBe(0);
    expect(hitTest(tree, 48, 53, 5)).toBe(3);
  });

  it('returns null when nothing is close enough', () => {
    expect(hitTest(tree, 25, 25, 5)).toBeNull();
  });

  it('picks the closer node when two are in range', () => {
    expect(hitTest(tree, 60, 30, 100)).toBe(3);
  });

  it('works on an empty graph', () => {
    expect(hitTest(buildNodeIndex(new Float32Array(0), 0), 0, 0, 10)).toBeNull();
  });
});

describe('camera', () => {
  const camera: Camera = { x: 40, y: -20, k: 2 };

  it('screen and world conversions are inverses', () => {
    const world = screenToWorld(camera, 123, 45);
    const back = worldToScreen(camera, world.x, world.y);
    expect(back.x).toBeCloseTo(123);
    expect(back.y).toBeCloseTo(45);
  });

  it('zooms around the pointer: the point under the mouse stays still', () => {
    const before = screenToWorld(camera, 300, 200);
    const zoomed = zoomAt(camera, 300, 200, 1.5);
    const after = screenToWorld(zoomed, 300, 200);
    expect(zoomed.k).toBeCloseTo(3);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('clamps the zoom to its limits', () => {
    expect(zoomAt(camera, 0, 0, 1000).k).toBe(ZOOM_LIMITS.max);
    expect(zoomAt(camera, 0, 0, 0.00001).k).toBe(ZOOM_LIMITS.min);
  });

  it('pans by a screen distance', () => {
    expect(panBy(camera, 5, -5)).toEqual({ x: 45, y: -25, k: 2 });
  });

  it('fits every position on screen', () => {
    const positions = new Float32Array([-500, -200, 800, 300, 0, 0]);
    const fitted = fitPositions(positions, 3, 800, 600);
    const view = visibleWorldRect(fitted, 800, 600);
    for (let i = 0; i < 3; i++) {
      expect(positions[i * 2]).toBeGreaterThanOrEqual(view.minX);
      expect(positions[i * 2]).toBeLessThanOrEqual(view.maxX);
      expect(positions[i * 2 + 1]).toBeGreaterThanOrEqual(view.minY);
      expect(positions[i * 2 + 1]).toBeLessThanOrEqual(view.maxY);
    }
  });

  it('centres a world point on screen', () => {
    const centred = centreOn(camera, 70, 30, 800, 600);
    const screen = worldToScreen(centred, 70, 30);
    expect(screen.x).toBeCloseTo(400);
    expect(screen.y).toBeCloseTo(300);
  });
});

describe('planFrame (culling and level of detail)', () => {
  const { graph, positions } = rowGraph(100); // x from 0 to 990

  it('keeps only the nodes inside the viewport', () => {
    // k = 1, camera at 0: the screen shows world x 0..200 (plus a small margin).
    const plan = planFrame({
      graph,
      positions,
      camera: { x: 0, y: 100, k: 1 },
      width: 200,
      height: 200,
      selected: null,
      hovered: null,
    });
    expect(plan.nodes.length).toBeGreaterThan(15);
    expect(plan.nodes.length).toBeLessThan(25);
    expect(plan.nodes).not.toContain(99);
    // A link is kept when one of its ends is on screen.
    expect(plan.links.length).toBeGreaterThanOrEqual(plan.nodes.length - 1);
  });

  it('draws dots and no labels when zoomed out', () => {
    const plan = planFrame({
      graph,
      positions,
      camera: { x: 0, y: 100, k: SHAPE_ZOOM / 2 },
      width: 800,
      height: 200,
      selected: null,
      hovered: null,
    });
    expect(plan.detail).toBe('dots');
    expect(plan.labels).toEqual([]);
  });

  it('draws shapes and labels when zoomed in', () => {
    const plan = planFrame({
      graph,
      positions,
      camera: { x: 0, y: 100, k: LABEL_ZOOM },
      width: 400,
      height: 200,
      selected: null,
      hovered: null,
    });
    expect(plan.detail).toBe('shapes');
    expect(plan.labels.length).toBe(plan.nodes.length);
  });

  it('caps the number of labels', () => {
    const big = rowGraph(1000);
    const plan = planFrame({
      graph: big.graph,
      positions: big.positions,
      // Squash the world so all 1000 nodes are on screen at label zoom.
      camera: { x: 0, y: 100, k: LABEL_ZOOM },
      width: 20000,
      height: 200,
      selected: null,
      hovered: null,
    });
    expect(plan.labels.length).toBeLessThanOrEqual(MAX_LABELS);
  });

  it('always labels the selected node, even zoomed out', () => {
    const plan = planFrame({
      graph,
      positions,
      camera: { x: 0, y: 100, k: 0.5 },
      width: 800,
      height: 200,
      selected: 3,
      hovered: null,
    });
    expect(plan.labels).toEqual([3]);
  });
});

/**
 * WHAT   The canvas camera: pan and zoom as one small transform, with pure helper functions.
 * WHY    A canvas has no DOM nodes to scroll or scale. We keep "where is the camera" in three
 *        numbers and convert between world space (layout positions) and screen pixels.
 * TOPIC  2D transforms; zoom around the cursor; viewport culling rectangles; pure functions
 *        that are easy to test.
 * HOW    screen = world x k + (x, y). Zooming at a point keeps the world point under the
 *        cursor fixed: compute it before, change k, then move (x, y) so it lands back under
 *        the cursor. `visibleWorldRect` is the inverse transform of the screen rectangle;
 *        the renderer skips everything outside it.
 * TRADE-OFF  We wrote 60 lines instead of using d3-zoom. d3-zoom handles touch and inertia,
 *        but it owns the DOM events; here every gesture has a matching keyboard command and
 *        the logic stays testable.
 * SAY IT "The camera is three numbers; zoom-at-cursor keeps the point under the mouse still."
 * SEE    apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx
 */

export interface Camera {
  /** Screen offset in CSS pixels. */
  readonly x: number;
  readonly y: number;
  /** Zoom factor: 1 = one world unit per CSS pixel. */
  readonly k: number;
}

export const ZOOM_LIMITS = { min: 0.05, max: 8 } as const;

export interface Rect {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** @example screenToWorld(camera, event.offsetX, event.offsetY) */
export function screenToWorld(camera: Camera, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - camera.x) / camera.k, y: (sy - camera.y) / camera.k };
}

/** @example worldToScreen(camera, node.x, node.y) */
export function worldToScreen(camera: Camera, wx: number, wy: number): { x: number; y: number } {
  return { x: wx * camera.k + camera.x, y: wy * camera.k + camera.y };
}

/**
 * Zooms by `factor` around a screen point, keeping that point still.
 * @example camera = zoomAt(camera, mouseX, mouseY, 1.2);
 */
export function zoomAt(camera: Camera, sx: number, sy: number, factor: number): Camera {
  const k = Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, camera.k * factor));
  const world = screenToWorld(camera, sx, sy);
  return { k, x: sx - world.x * k, y: sy - world.y * k };
}

/** Moves the camera by a screen distance. @example camera = panBy(camera, dx, dy); */
export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x + dx, y: camera.y + dy };
}

/**
 * The world rectangle the screen shows, grown by `margin` screen pixels.
 * @example const view = visibleWorldRect(camera, 800, 600, 20);
 */
export function visibleWorldRect(camera: Camera, width: number, height: number, margin = 0): Rect {
  const a = screenToWorld(camera, -margin, -margin);
  const b = screenToWorld(camera, width + margin, height + margin);
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
}

/** True when the world point is inside the rectangle. @example inRect(view, x, y) */
export function inRect(rect: Rect, x: number, y: number): boolean {
  return x >= rect.minX && x <= rect.maxX && y >= rect.minY && y <= rect.maxY;
}

/**
 * A camera that shows every position with some padding.
 * @example camera = fitPositions(positions, count, width, height);
 */
export function fitPositions(
  positions: Float32Array,
  count: number,
  width: number,
  height: number,
  padding = 40,
): Camera {
  if (count === 0 || width <= 0 || height <= 0) return { x: width / 2, y: height / 2, k: 1 };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < count; i++) {
    const x = positions[i * 2] ?? 0;
    const y = positions[i * 2 + 1] ?? 0;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const k = Math.min(
    ZOOM_LIMITS.max,
    Math.max(ZOOM_LIMITS.min, Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY)),
  );
  return { k, x: width / 2 - ((minX + maxX) / 2) * k, y: height / 2 - ((minY + maxY) / 2) * k };
}

/**
 * A camera centred on a world point, at least at `minZoom`.
 * @example camera = centreOn(camera, x, y, width, height, 2);
 */
export function centreOn(camera: Camera, wx: number, wy: number, width: number, height: number, minZoom = 0): Camera {
  const k = Math.max(camera.k, minZoom);
  return { k, x: width / 2 - wx * k, y: height / 2 - wy * k };
}

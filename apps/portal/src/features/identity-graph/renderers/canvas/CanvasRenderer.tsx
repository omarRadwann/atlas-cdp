/**
 * WHAT   Renderer B: draws the graph on a <canvas> with pan, zoom, hover, select and a full
 *        keyboard model. Built for thousands of nodes.
 * WHY    The DOM renderer creates elements per node and edge; at 5,000 nodes layout and paint
 *        get slow. A canvas is one element: the cost is only our drawing code.
 * TOPIC  Canvas rendering in React: refs instead of state for per-frame data, requestAnimationFrame
 *        batching ("draw at most once per frame"), device pixel ratio, ResizeObserver,
 *        non-passive wheel listeners, quadtree hit testing, accessibility for a canvas.
 * HOW    - React renders the <canvas> once. The camera, hover and the quadtree live in REFS:
 *          they change 60 times a second and must not cause React renders.
 *        - Any change calls `invalidate()`, which schedules one rAF draw. Ten changes in one
 *          frame still draw once.
 *        - The camera follows the layout (auto-fit) until the user pans or zooms.
 *        - Keyboard: arrows move the selection to the nearest node in that direction,
 *          Shift+arrows pan, + and - zoom, 0 fits, Enter expands, Escape clears.
 *          A live region announces the selected node to screen readers.
 * TRADE-OFF  We re-implement what the DOM gives for free (hit testing, focus, text). For
 *        200 nodes React Flow is the better choice; for 5,000 the canvas is the only one that stays smooth.
 * SAY IT "Per-frame state lives in refs, and a rAF flag makes many updates cost one draw."
 * SEE    apps/portal/src/features/identity-graph/renderers/canvas/draw.ts, learn/performance/canvas-svg-dom
 */
import { IconButton } from '@atlas/ui';
import { Maximize, Minus, Plus } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useFocusNode } from '../../hooks/useFocusNode.ts';
import { useThemeColors } from '../../hooks/useThemeColors.ts';
import { directionFromKey, nearestNode, nextNodeInDirection } from '../../model/keyboard-nav.ts';
import type { GraphRendererProps } from '../types.ts';
import { centreOn, fitPositions, panBy, screenToWorld, zoomAt, type Camera } from './camera.ts';
import { drawGraph, planFrame, NODE_RADIUS } from './draw.ts';
import { buildNodeIndex, hitTest, type NodeIndex } from './hit-test.ts';

const PAN_STEP = 60;
const ZOOM_STEP = 1.25;
/** Pointer movement (px) below which a press counts as a click, not a drag. */
const CLICK_SLOP = 4;

function hasSpread(positions: Float32Array): boolean {
  for (let i = 2; i < positions.length; i++) if (positions[i] !== positions[i % 2]) return true;
  return false;
}

/**
 * The canvas graph renderer.
 * @example <CanvasRenderer graph={rg} positions={pos} selectedId={id} onSelect={setId} label="Identity graph" />
 */
export function CanvasRenderer({
  graph,
  positions,
  selectedId,
  onSelect,
  onExpand,
  focusRequest,
  label,
  onStats,
}: GraphRendererProps) {
  const { t } = useTranslation('identity-graph');
  const helpId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const colors = useThemeColors();

  // Per-frame state: refs, not state (see header).
  const cameraRef = useRef<Camera>({ x: 0, y: 0, k: 1 });
  const hoveredRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const treeRef = useRef<{ positions: Float32Array; tree: NodeIndex } | null>(null);
  const autoFitRef = useRef(true);
  const pointerRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  const selectedIndex = selectedId === null ? null : (graph.indexOf.get(selectedId) ?? null);

  // WHY a "latest props" ref: the rAF callback and DOM listeners are created once, but must
  // read the newest props. Updating a ref in a layout effect avoids stale closures.
  const latest = useRef({ graph, positions, selectedIndex, colors, size, onStats });
  useLayoutEffect(() => {
    latest.current = { graph, positions, selectedIndex, colors, size, onStats };
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const current = latest.current;
    if (!canvas || !ctx || current.size.width === 0) return;
    const started = performance.now();
    const dpr = window.devicePixelRatio || 1;
    // Draw in CSS pixels; the transform maps them to device pixels (sharp on retina screens).
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const input = {
      graph: current.graph,
      positions: current.positions,
      camera: cameraRef.current,
      width: current.size.width,
      height: current.size.height,
      selected: current.selectedIndex,
      hovered: hoveredRef.current,
    };
    const plan = planFrame(input);
    drawGraph(ctx, input, plan, {
      background: current.colors.background,
      link: current.colors.muted,
      label: current.colors.foreground,
      labelHalo: current.colors.background,
      selection: current.colors.primary,
    });
    current.onStats?.({
      nodesDrawn: plan.nodes.length,
      linksDrawn: plan.links.length,
      drawMs: performance.now() - started,
    });
  }, []);

  const invalidate = useCallback(() => {
    // Many changes in one frame -> one draw.
    frameRef.current ??= requestAnimationFrame(() => {
      frameRef.current = null;
      draw();
    });
  }, [draw]);

  useEffect(
    () => () => {
      // Cleanup: a frame scheduled after unmount would draw on a detached canvas.
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      // PITFALL: cancelling is not enough; the ref must be emptied too. `invalidate` only
      // schedules when the ref is null. In development, Strict Mode mounts, unmounts and mounts
      // again: the old id of the cancelled frame stayed in the ref, so no frame was ever
      // scheduled again and the canvas stayed blank. Rule: whoever clears a timer resets its ref.
      frameRef.current = null;
    },
    [],
  );

  // Track the container size.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return undefined;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setSize((old) =>
        old.width === rect.width && old.height === rect.height ? old : { width: rect.width, height: rect.height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Match the bitmap to the size times the device pixel ratio.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    invalidate();
  }, [size, invalidate]);

  // New graph: let the camera follow the layout again.
  useEffect(() => {
    autoFitRef.current = true;
    hoveredRef.current = null;
  }, [graph]);

  // New positions or selection: maybe refit, then redraw.
  useEffect(() => {
    if (autoFitRef.current && size.width > 0 && hasSpread(positions)) {
      cameraRef.current = fitPositions(positions, graph.nodes.length, size.width, size.height);
    }
    invalidate();
  }, [graph, positions, selectedIndex, colors, size, invalidate]);

  const centreOnIndex = useCallback(
    (index: number) => {
      const x = latest.current.positions[index * 2];
      const y = latest.current.positions[index * 2 + 1];
      if (x === undefined || y === undefined) return;
      autoFitRef.current = false;
      cameraRef.current = centreOn(cameraRef.current, x, y, latest.current.size.width, latest.current.size.height, 1.5);
      invalidate();
    },
    [invalidate],
  );

  // "Focus this node" requests from the page (search). The hook keeps a request pending until
  // the node has a position and the canvas has a size (size 0 would centre on the wrong point).
  useFocusNode({ request: focusRequest, graph, positions, ready: size.width > 0, onFocus: centreOnIndex });

  const moveCamera = useCallback(
    (next: Camera) => {
      autoFitRef.current = false;
      cameraRef.current = next;
      invalidate();
    },
    [invalidate],
  );

  // PITFALL: React's onWheel is passive, so preventDefault() would not stop the page scrolling.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0015);
      moveCamera(zoomAt(cameraRef.current, event.offsetX, event.offsetY, factor));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [moveCamera]);

  const nodeAt = (sx: number, sy: number): number | null => {
    const current = latest.current;
    if (treeRef.current?.positions !== current.positions) {
      // Rebuild the quadtree only when a new positions array has arrived.
      treeRef.current = {
        positions: current.positions,
        tree: buildNodeIndex(current.positions, current.graph.nodes.length),
      };
    }
    const world = screenToWorld(cameraRef.current, sx, sy);
    // Hit radius: the drawn radius, but never smaller than 6 screen pixels (easy to hit).
    const radius = Math.max(NODE_RADIUS, 6 / cameraRef.current.k);
    return hitTest(treeRef.current.tree, world.x, world.y, radius);
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const press = pointerRef.current;
    if (press?.id === event.pointerId) {
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (press.moved || Math.abs(dx) + Math.abs(dy) > CLICK_SLOP) {
        press.moved = true;
        press.x = event.clientX;
        press.y = event.clientY;
        moveCamera(panBy(cameraRef.current, dx, dy));
      }
      return;
    }
    const hit = nodeAt(event.nativeEvent.offsetX, event.nativeEvent.offsetY);
    if (hit !== hoveredRef.current) {
      hoveredRef.current = hit;
      event.currentTarget.style.cursor = hit === null ? 'grab' : 'pointer';
      invalidate();
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const press = pointerRef.current;
    pointerRef.current = null;
    if (!press || press.moved) return;
    const hit = nodeAt(event.nativeEvent.offsetX, event.nativeEvent.offsetY);
    onSelect(hit === null ? null : (latest.current.graph.nodes[hit]?.id ?? null));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { graph: g, positions: p, size: s } = latest.current;
    const direction = directionFromKey(event.key);
    if (direction && event.shiftKey) {
      event.preventDefault();
      // Moving the camera left means the picture slides right, hence the signs.
      const [dx, dy] = (
        { left: [PAN_STEP, 0], right: [-PAN_STEP, 0], up: [0, PAN_STEP], down: [0, -PAN_STEP] } as const
      )[direction];
      moveCamera(panBy(cameraRef.current, dx, dy));
      return;
    }
    if (direction) {
      event.preventDefault();
      let next: number | null;
      if (selectedIndex === null) {
        // Nothing selected yet: start from the node nearest the screen centre.
        const centre = screenToWorld(cameraRef.current, s.width / 2, s.height / 2);
        next = nearestNode(p, g.nodes.length, centre.x, centre.y);
      } else {
        next = nextNodeInDirection(p, g.nodes.length, selectedIndex, direction);
      }
      const node = next === null ? undefined : g.nodes[next];
      if (next !== null && node) {
        onSelect(node.id);
        centreOnIndex(next);
      }
      return;
    }
    switch (event.key) {
      case '+':
      case '=':
        event.preventDefault();
        moveCamera(zoomAt(cameraRef.current, s.width / 2, s.height / 2, ZOOM_STEP));
        return;
      case '-':
        event.preventDefault();
        moveCamera(zoomAt(cameraRef.current, s.width / 2, s.height / 2, 1 / ZOOM_STEP));
        return;
      case '0':
        event.preventDefault();
        moveCamera(fitPositions(p, g.nodes.length, s.width, s.height));
        return;
      case 'Enter':
        if (onExpand && selectedId !== null) {
          event.preventDefault();
          onExpand(selectedId);
        }
        return;
      case 'Escape':
        onSelect(null);
        return;
      default:
        return;
    }
  };

  const zoomBy = (factor: number) => {
    moveCamera(zoomAt(cameraRef.current, size.width / 2, size.height / 2, factor));
  };

  const selectedNode = selectedIndex === null ? undefined : graph.nodes[selectedIndex];

  return (
    // WHY dir="ltr": the graph is a picture in world coordinates; mirroring it would not add meaning.
    <div ref={containerRef} dir="ltr" className="relative h-full min-h-80 w-full overflow-hidden">
      {/* WHY a wrapper: the focusable "application" is this div; the canvas inside is only a
          picture of it. role="application" tells screen readers to pass arrow keys to us. */}
      {/* eslint-disable jsx-a11y-x/no-noninteractive-element-interactions, jsx-a11y-x/no-noninteractive-tabindex -- the plugin lists "application" as non-interactive, but WAI-ARIA defines it as a focusable widget that owns its keys */}
      <div
        tabIndex={0}
        role="application"
        onKeyDown={onKeyDown}
        aria-roledescription={t('canvas.roleDescription')}
        aria-label={label}
        aria-describedby={helpId}
        className="absolute inset-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
      >
        {/* eslint-enable jsx-a11y-x/no-noninteractive-element-interactions, jsx-a11y-x/no-noninteractive-tabindex */}
        <canvas
          ref={canvasRef}
          aria-hidden
          className="block cursor-grab touch-none"
          style={{ width: size.width, height: size.height }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            pointerRef.current = null;
          }}
          onPointerLeave={() => {
            if (hoveredRef.current !== null) {
              hoveredRef.current = null;
              invalidate();
            }
          }}
        />
      </div>
      <p id={helpId} className="sr-only">
        {t('canvas.help')}
      </p>
      <p className="sr-only" aria-live="polite">
        {selectedNode
          ? t('canvas.selected', { label: selectedNode.label, type: t(`nodeType.${selectedNode.type}`) })
          : ''}
      </p>
      <div className="absolute end-2 bottom-2 flex flex-col gap-1 rounded-md border bg-surface p-1 shadow-sm">
        <IconButton size="sm" label={t('controls.zoomIn')} icon={<Plus />} onClick={() => zoomBy(ZOOM_STEP)} />
        <IconButton size="sm" label={t('controls.zoomOut')} icon={<Minus />} onClick={() => zoomBy(1 / ZOOM_STEP)} />
        <IconButton
          size="sm"
          label={t('controls.fit')}
          icon={<Maximize />}
          onClick={() => moveCamera(fitPositions(positions, graph.nodes.length, size.width, size.height))}
        />
      </div>
    </div>
  );
}

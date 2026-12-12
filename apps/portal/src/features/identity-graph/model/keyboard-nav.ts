/**
 * WHAT   Spatial keyboard navigation: "which node is to the left of this one?".
 * WHY    A graph has no natural reading order, so Tab alone is useless with 200 nodes.
 *        Arrow keys that jump to the nearest node in that direction give keyboard users the
 *        same quick movement a mouse user has (WCAG 2.1.1 Keyboard).
 * TOPIC  Accessibility: keyboard paths for pointer actions; roving tabindex; a pure,
 *        testable algorithm kept outside React.
 * HOW    For the pressed direction, look at every other node. Keep the ones inside a 90 degree
 *        cone around that direction. Score = distance along the direction + 2 x the sideways
 *        distance, so a node straight ahead beats a closer node far to the side.
 *        Lowest score wins. O(n) per key press, fine even for 5,000 nodes.
 * TRADE-OFF  Spatial navigation depends on the layout: after a re-layout the "left" node
 *        changes. The alternative (walk edges: next neighbour) is stable but feels random on screen.
 * SAY IT "Arrow keys jump to the nearest node in that direction; only the active node is a tab stop."
 * SEE    apps/portal/src/features/identity-graph/renderers/flow/IdentityFlowNode.tsx
 */

export type Direction = 'left' | 'right' | 'up' | 'down';

const VECTORS: Record<Direction, readonly [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

/**
 * Maps a keyboard key to a direction, or null for other keys.
 * @example directionFromKey('ArrowUp') // 'up'
 */
export function directionFromKey(key: string): Direction | null {
  switch (key) {
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    default:
      return null;
  }
}

/**
 * Index of the best node in `direction` from node `from`, or null when there is none.
 * @example
 * const next = nextNodeInDirection(positions, count, 4, 'left');
 */
export function nextNodeInDirection(
  positions: Float32Array,
  count: number,
  from: number,
  direction: Direction,
): number | null {
  const ox = positions[from * 2];
  const oy = positions[from * 2 + 1];
  if (ox === undefined || oy === undefined) return null;
  const [dx, dy] = VECTORS[direction];
  let best: number | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i < count; i++) {
    if (i === from) continue;
    const x = positions[i * 2];
    const y = positions[i * 2 + 1];
    if (x === undefined || y === undefined) continue;
    const vx = x - ox;
    const vy = y - oy;
    const along = vx * dx + vy * dy;
    const side = Math.abs(vx * dy - vy * dx);
    // Inside the 90 degree cone: further along than to the side.
    if (along <= 0 || side > along) continue;
    const score = along + 2 * side;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/**
 * Index of the node closest to a point (used to start keyboard navigation at the screen centre).
 * @example nearestNode(positions, count, 0, 0)
 */
export function nearestNode(positions: Float32Array, count: number, x: number, y: number): number | null {
  let best: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < count; i++) {
    const px = positions[i * 2];
    const py = positions[i * 2 + 1];
    if (px === undefined || py === undefined) continue;
    const distance = (px - x) ** 2 + (py - y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}

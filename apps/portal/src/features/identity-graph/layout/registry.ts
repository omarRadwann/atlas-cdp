/**
 * WHAT   The layout registry: layout id -> strategy.
 * WHY    The layout picker and the page look strategies up by id; adding a layout means one
 *        new file and one line here, and no `switch` anywhere else (open/closed principle).
 * TOPIC  Strategy pattern + registry; `satisfies` to check that every id has a strategy.
 * HOW    A `Record<LayoutId, LayoutStrategy>`; `satisfies` fails to compile if an id is missing.
 * TRADE-OFF  All three layouts load with the feature, dagre included. Lazy
 *        loading each strategy would save bytes but make `layout()` asynchronous.
 * SAY IT "A typed registry replaces a switch: new layout, new entry, nothing else changes."
 * SEE    apps/portal/src/features/identity-graph/layout/types.ts
 */
import { dagreLayout } from './dagre.ts';
import { forceLayout } from './force.ts';
import { radialLayout } from './radial.ts';
import type { LayoutId, LayoutStrategy } from './types.ts';

export const LAYOUTS = {
  force: forceLayout,
  radial: radialLayout,
  dagre: dagreLayout,
} as const satisfies Record<LayoutId, LayoutStrategy>;

/**
 * Narrows any string (for example from the URL) to a layout id.
 * @example isLayoutId(searchParams.get('layout')) ? ... : 'force'
 */
export function isLayoutId(value: unknown): value is LayoutId {
  return typeof value === 'string' && Object.hasOwn(LAYOUTS, value);
}

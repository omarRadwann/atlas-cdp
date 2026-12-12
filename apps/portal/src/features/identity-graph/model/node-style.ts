/**
 * WHAT   How each node type looks: colour, shape (for the canvas) and icon (for React Flow).
 * WHY    Both renderers must show the same visual language, and colour alone is not enough:
 *        about 1 in 12 men has a colour vision deficiency. So every type also has a shape
 *        (canvas) or an icon and a text badge (DOM).
 * TOPIC  Accessibility: do not rely on colour alone (WCAG 1.4.1); a lookup table typed with
 *        `satisfies` so a missing type does not compile.
 * HOW    `NODE_STYLE` maps every `IdentityNodeType` to its style. `satisfies Record<...>`
 *        checks that all six types are present while keeping the exact literal types.
 *        The colours are mid-tones chosen to be readable on both the light and dark themes.
 * TRADE-OFF  Fixed colours do not follow the white-label brand colour; the brand colour is
 *        used for selection instead, so node types stay recognisable in every theme.
 * SAY IT "Every node type has a colour AND a shape or icon, so the graph works without colour."
 * SEE    apps/portal/src/features/identity-graph/renderers/canvas/draw.ts, learn/design-system/tokens
 */
import type { IdentityNodeType } from '@atlas/domain/identity-graph';
import { CreditCard, Cookie, Mail, Phone, Smartphone, User, type LucideIcon } from 'lucide-react';

export type NodeShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'hexagon' | 'pill';

export interface NodeStyle {
  readonly color: string;
  readonly shape: NodeShape;
  readonly icon: LucideIcon;
}

export const NODE_STYLE = {
  person: { color: '#6366f1', shape: 'circle', icon: User },
  email: { color: '#0284c7', shape: 'square', icon: Mail },
  phone: { color: '#059669', shape: 'diamond', icon: Phone },
  device: { color: '#d97706', shape: 'triangle', icon: Smartphone },
  cookie: { color: '#9333ea', shape: 'hexagon', icon: Cookie },
  loyaltyId: { color: '#db2777', shape: 'pill', icon: CreditCard },
} as const satisfies Record<IdentityNodeType, NodeStyle>;

/** All node types in legend order. */
export const NODE_TYPES_IN_ORDER = [
  'person',
  'email',
  'phone',
  'device',
  'cookie',
  'loyaltyId',
] as const satisfies readonly IdentityNodeType[];

/**
 * Link width from confidence: surer links are thicker.
 * @example linkWidth(0.95) // about 2.9
 */
export function linkWidth(confidence: number): number {
  return 0.75 + confidence * 2.25;
}

/** Links below this confidence are drawn dashed ("probably"). */
export const WEAK_LINK = 0.6;

/**
 * Confidence as a whole percent string for labels, formatted for the language.
 * @example formatConfidence(0.92, 'ar') // '٩٢٪'
 */
export function formatConfidence(confidence: number, language: string): string {
  let format = percentFormats.get(language);
  if (!format) {
    // WHY a cache: creating an Intl formatter is slow; a graph can have hundreds of edge labels.
    format = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 });
    percentFormats.set(language, format);
  }
  return format.format(confidence);
}
const percentFormats = new Map<string, Intl.NumberFormat>();

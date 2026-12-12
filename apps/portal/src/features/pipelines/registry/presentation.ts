/**
 * WHAT   The visual side of the node type registry: an icon per node kind, and colours per
 *        category and per port type.
 * WHY    The domain catalogue says what a kind DOES; the portal decides how it LOOKS. Keeping the
 *        looks here keeps `@atlas/domain` free of React and icons.
 * TOPIC  Registry pattern; open/closed principle; exhaustive `Record<Union, T>` maps.
 * HOW    `KIND_ICONS` is a `Record<NodeKind, LucideIcon>`. If someone adds a kind to the domain
 *        catalogue and forgets the icon, TypeScript reports the missing key here. That is the
 *        compiler acting as a checklist. The node component, palette and minimap only read these maps.
 * TRADE-OFF  Two files per new kind (domain spec + icon) instead of one. The gain: the domain stays
 *        pure and testable in Node, and the UI cannot forget a kind.
 * SAY IT "A Record keyed by the union makes the compiler list every place a new node kind needs."
 * SEE    packages/domain/src/pipelines/catalogue.ts, apps/portal/src/features/pipelines/components/nodes/PipelineNode.tsx
 */
import type { NodeCategory, NodeKind, PortType } from '@atlas/domain/pipelines';
import {
  CopyMinus,
  FileSpreadsheet,
  FingerprintPattern,
  Funnel,
  GitMerge,
  Globe,
  Mail,
  Megaphone,
  RadioTower,
  Shuffle,
  Smartphone,
  Timer,
  Users,
  Warehouse,
  Webhook,
  type LucideIcon,
} from 'lucide-react';

/** One icon per kind. A missing kind is a compile error. */
export const KIND_ICONS: Record<NodeKind, LucideIcon> = {
  'web-events': Globe,
  'mobile-app': Smartphone,
  'crm-file': FileSpreadsheet,
  'streaming-topic': RadioTower,
  filter: Funnel,
  'map-fields': Shuffle,
  join: GitMerge,
  deduplicate: CopyMinus,
  'identity-resolution': FingerprintPattern,
  'aggregate-window': Timer,
  'segment-store': Users,
  'email-tool': Mail,
  'ad-audience': Megaphone,
  webhook: Webhook,
  warehouse: Warehouse,
};

/** Accent classes per category (token-based, so they follow the theme and brand colour). */
export const CATEGORY_ACCENT: Record<NodeCategory, string> = {
  source: 'border-s-success',
  transform: 'border-s-primary',
  destination: 'border-s-warning',
};

/** Minimap fill per category, as CSS colours from the design tokens. */
export const CATEGORY_MINIMAP_COLOR: Record<NodeCategory, string> = {
  source: 'var(--success)',
  transform: 'var(--primary)',
  destination: 'var(--warning)',
};

/**
 * Handle colour per port type, so matching ports are easy to spot.
 * WHY the `!` (important): React Flow's stylesheet is in a CSS layer declared after Tailwind's, so it would win otherwise.
 */
export const PORT_CLASS: Record<PortType, string> = {
  events: 'bg-primary!',
  records: 'bg-success!',
  profiles: 'bg-warning!',
};

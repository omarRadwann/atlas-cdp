/**
 * WHAT   The `LayoutStrategy` interface: "give me positions for this graph".
 * WHY    The explorer offers three layouts (force, radial, dagre). The page must not care
 *        which one is active; it calls `strategy.layout(input)` and draws the result.
 * TOPIC  Strategy pattern; Liskov substitution (every strategy honours the same contract);
 *        open/closed (a new layout is one new file plus one registry line).
 * HOW    Input: node count, index links, the root index, the text direction and spacing.
 *        Output: a `Float32Array` of [x, y] CENTRE positions, in node order.
 *        `previous` lets a strategy keep nodes where the user last saw them.
 * TRADE-OFF  A synchronous interface is simple, but it blocks the main thread. That is fine
 *        for the ~200-node neighbourhood; the 5,000-node sample runs force in a Web Worker.
 * SAY IT "Layouts are strategies behind one interface, so the page swaps them without an if."
 * SEE    apps/portal/src/features/identity-graph/layout/registry.ts, learn/patterns/strategy
 */

export interface LayoutLink {
  readonly source: number;
  readonly target: number;
  readonly confidence: number;
}

/** 'cards' = React Flow boxes (about 180 x 56 px); 'dots' = small canvas shapes. */
export type LayoutSpacing = 'cards' | 'dots';

export interface LayoutInput {
  readonly nodeCount: number;
  readonly links: readonly LayoutLink[];
  /** The node the user started from; radial and dagre put it at the centre or the start. */
  readonly rootIndex: number;
  readonly direction: 'ltr' | 'rtl';
  readonly spacing: LayoutSpacing;
  /** Last known positions by node index (for "keep the mental map" after an expand). */
  readonly previous?: (index: number) => { x: number; y: number } | null;
}

export const LAYOUT_IDS = ['force', 'radial', 'dagre'] as const;
export type LayoutId = (typeof LAYOUT_IDS)[number];

export interface LayoutStrategy {
  readonly id: LayoutId;
  /** i18n key of the name shown in the layout picker. */
  readonly labelKey: `layout.${LayoutId}`;
  layout(input: LayoutInput): Float32Array;
}

/** Spacing numbers per mode, shared by every strategy. */
export const SPACING = {
  cards: { link: 170, collide: 100, ring: 230, nodeWidth: 190, nodeHeight: 56, rankGap: 110 },
  dots: { link: 26, collide: 5, ring: 60, nodeWidth: 14, nodeHeight: 14, rankGap: 30 },
} as const satisfies Record<LayoutSpacing, Record<string, number>>;

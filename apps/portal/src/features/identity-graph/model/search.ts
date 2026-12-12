/**
 * WHAT   Search over the loaded nodes: "find the node whose label or id contains this text".
 * WHY    In a graph of 200 (or 5,000) nodes, finding one by eye is slow. Search plus
 *        "focus" (select it and move the camera to it) is the fastest way in.
 * TOPIC  Pure functions; locale-aware, case-insensitive matching; ranking results.
 * HOW    Lower-case both sides with the page language, then rank: label starts with the
 *        text (best), label contains it, id contains it. Return at most `limit` results so
 *        the list stays short and fast to render.
 * TRADE-OFF  A linear scan is O(n) per keystroke. For 5,000 nodes that is well under a
 *        millisecond; an index (trie) would only pay off for far larger graphs.
 * SAY IT "Search is a pure ranked filter; the component only renders the top few results."
 * SEE    apps/portal/src/features/identity-graph/components/NodeSearch.tsx
 */
import type { RenderNode } from './render-graph.ts';

export interface SearchHit {
  readonly index: number;
  readonly node: RenderNode;
}

/**
 * Ranked matches for `text` among `nodes`.
 * @example searchNodes(graph.nodes, 'aisha', 'en', 8)
 */
export function searchNodes(nodes: readonly RenderNode[], text: string, language: string, limit = 8): SearchHit[] {
  const needle = text.trim().toLocaleLowerCase(language);
  if (needle === '') return [];
  const ranked: { hit: SearchHit; rank: number }[] = [];
  nodes.forEach((node, index) => {
    const label = node.label.toLocaleLowerCase(language);
    let rank = -1;
    if (label.startsWith(needle)) rank = 0;
    else if (label.includes(needle)) rank = 1;
    else if (node.id.toLocaleLowerCase(language).includes(needle)) rank = 2;
    if (rank >= 0) ranked.push({ hit: { index, node }, rank });
  });
  // Stable sort: equal ranks keep graph order.
  ranked.sort((a, b) => a.rank - b.rank);
  return ranked.slice(0, limit).map((entry) => entry.hit);
}

/**
 * WHAT   `RenderGraph`: the one small shape both renderers draw, and converters to it from the
 *        domain graph (neighbourhood) and from the compact sample (5,000 nodes).
 * WHY    The two renderers (React Flow and canvas) must be swappable. If each one read a
 *        different data shape, the page would need `if (renderer === ...)` everywhere.
 * TOPIC  Adapter pattern; data-oriented design (arrays and indexes instead of object graphs).
 * HOW    Nodes are an array; links point at nodes by INDEX. Positions live in a separate
 *        `Float32Array` as [x0, y0, x1, y1, ...] in the same order as `nodes`.
 *        Indexes and typed arrays are what a Web Worker can transfer cheaply and what a
 *        canvas loop can read without creating objects.
 * TRADE-OFF  Index-based links are fast but fragile: if you reorder `nodes`, every link
 *        breaks. We always rebuild links together with nodes, never edit them separately.
 * SAY IT "Both renderers read one index-based graph plus a typed array of positions."
 * SEE    apps/portal/src/features/identity-graph/renderers/types.ts, learn/performance/canvas-vs-svg-vs-dom
 */
import type { GraphSample, IdentityGraph, IdentityNodeType, MatchSource } from '@atlas/domain/identity-graph';
import { nodeTypeOf } from '@atlas/domain/identity-graph';

export interface RenderNode {
  readonly id: string;
  readonly type: IdentityNodeType;
  readonly label: string;
}

export interface RenderLink {
  /** Index into `RenderGraph.nodes`. */
  readonly source: number;
  /** Index into `RenderGraph.nodes`. */
  readonly target: number;
  readonly confidence: number;
  /** Where the link came from, when known (the sample leaves it out to stay small). */
  readonly matchSource?: MatchSource;
}

export interface RenderGraph {
  readonly nodes: readonly RenderNode[];
  readonly links: readonly RenderLink[];
  /** id -> index, built once so lookups are O(1). */
  readonly indexOf: ReadonlyMap<string, number>;
}

/** An empty graph, shared so "no data" never allocates. */
export const EMPTY_RENDER_GRAPH: RenderGraph = { nodes: [], links: [], indexOf: new Map() };

/**
 * Converts the domain graph (people, identifiers, edges) to the render shape.
 * Node order follows the domain graph; links use the indexes of that order.
 * @example const rg = fromIdentityGraph(graph);
 */
export function fromIdentityGraph(graph: IdentityGraph): RenderGraph {
  const nodes: RenderNode[] = graph.nodes.map((node) => ({
    id: node.id,
    type: nodeTypeOf(node),
    label: node.kind === 'person' ? node.name : node.value,
  }));
  const indexOf = new Map(nodes.map((node, index) => [node.id, index]));
  const links: RenderLink[] = [];
  for (const edge of graph.edges) {
    const source = indexOf.get(edge.personId);
    const target = indexOf.get(edge.identifierId);
    // PITFALL: a partial graph can hold an edge whose other end is not loaded; skip it.
    if (source === undefined || target === undefined) continue;
    links.push({ source, target, confidence: edge.confidence, matchSource: edge.source });
  }
  return { nodes, links, indexOf };
}

/**
 * Converts the compact sample, optionally keeping only the first `limit` nodes
 * (so the DOM renderer can be tried with fewer nodes).
 * @example const rg = fromSample(sample, 1000);
 */
export function fromSample(sample: GraphSample, limit = Number.POSITIVE_INFINITY): RenderGraph {
  const nodes = sample.nodes.length > limit ? sample.nodes.slice(0, limit) : sample.nodes;
  const links: RenderLink[] = [];
  for (const [source, target, confidence] of sample.links) {
    if (source < nodes.length && target < nodes.length) links.push({ source, target, confidence });
  }
  return { nodes, links, indexOf: new Map(nodes.map((node, index) => [node.id, index])) };
}

/**
 * Reads the position of node `index` from an interleaved positions array.
 * @example const p = positionAt(positions, 3); // { x, y } or null
 */
export function positionAt(positions: Float32Array, index: number): { x: number; y: number } | null {
  const x = positions[index * 2];
  const y = positions[index * 2 + 1];
  return x === undefined || y === undefined ? null : { x, y };
}

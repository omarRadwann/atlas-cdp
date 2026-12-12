/**
 * WHAT   Pure functions on the identity graph: neighbourhood expansion (BFS to depth N),
 *        graph union, patches (apply and invert), and the merge and split operations.
 * WHY    The mock server and the browser must agree on what "merge" and "split" do. Writing
 *        them once, as pure functions, means one tested implementation serves both sides.
 * TOPIC  Algorithms: breadth-first search by levels; immutable updates; invertible patches
 *        (the base of undo/redo); the Result type for expected failures.
 * HOW    - `expandNeighbourhood` walks level by level and stops at `depth` hops or at
 *          `maxNodes`. It takes a `neighbours(id)` function, so the server can generate
 *          neighbours lazily and the client can read them from a loaded graph.
 *        - A `GraphPatch` lists nodes and edges to add and to remove. Removals keep the
 *          full objects, so `invertPatch` is just "swap add and remove". Undo becomes
 *          "apply the inverted patch".
 *        - `mergePersons` and `splitPerson` do not change the graph. They return a patch
 *          (a plan). The caller decides when to apply it.
 * TRADE-OFF  Returning patches is one more step than mutating in place, but it gives undo,
 *        logging and "preview before you confirm" for free. A patch holds full objects, so
 *        it is bigger than a list of ids.
 * SAY IT "Merge and split return an invertible patch, so undo is applying the inverse."
 * SEE    packages/domain/src/history/history.ts, apps/portal/src/features/identity-graph/store.ts,
 *        learn/patterns/command
 */
import type { IdentityNodeId } from '../core/brand.ts';
import { err, ok, type Result } from '../core/result.ts';
import type { GraphPatch, IdentityEdge, IdentityGraph, IdentityNode, IdentityNodeType, PersonNode } from './schema.ts';

/**
 * The id of the edge between a person and an identifier. One edge per pair.
 * @example edgeKey(personId, emailId) // 'idn_person_000001--idn_0_0'
 */
export function edgeKey(personId: string, identifierId: string): string {
  return `${personId}--${identifierId}`;
}

/**
 * An undirected adjacency map: node id -> ids of its neighbours.
 * WHY undirected: "is this the same person?" does not care which way an edge points.
 * @example
 * const adj = buildIdentityAdjacency(graph);
 * adj.get(personId); // identifier ids
 */
export function buildIdentityAdjacency(graph: IdentityGraph): Map<IdentityNodeId, IdentityNodeId[]> {
  const adjacency = new Map<IdentityNodeId, IdentityNodeId[]>();
  for (const node of graph.nodes) adjacency.set(node.id, []);
  const link = (a: IdentityNodeId, b: IdentityNodeId) => {
    const list = adjacency.get(a);
    if (list) list.push(b);
    else adjacency.set(a, [b]);
  };
  for (const edge of graph.edges) {
    link(edge.personId, edge.identifierId);
    link(edge.identifierId, edge.personId);
  }
  return adjacency;
}

export interface ExpandOptions {
  /** Most hops from the start. 0 returns only the start node. */
  readonly depth: number;
  /** Stop adding nodes when this many are found. Default: no limit. */
  readonly maxNodes?: number;
}

export interface Neighbourhood<Id> {
  /** Every visited node with its distance (in hops) from the start. Insertion order = BFS order. */
  readonly depthOf: ReadonlyMap<Id, number>;
  /** True when `maxNodes` stopped the walk before `depth` was reached. */
  readonly truncated: boolean;
}

/**
 * Breadth-first search from `start`, up to `depth` hops and `maxNodes` nodes.
 * WHY by levels: BFS visits all nodes at distance 1 before any at distance 2, so cutting at
 * a node limit keeps the closest (most relevant) nodes, never a long thin path.
 * @example
 * const { depthOf } = expandNeighbourhood(personId, (id) => adj.get(id) ?? [], { depth: 2 });
 */
export function expandNeighbourhood<Id>(
  start: Id,
  neighbours: (id: Id) => Iterable<Id>,
  options: ExpandOptions,
): Neighbourhood<Id> {
  const maxNodes = options.maxNodes ?? Number.POSITIVE_INFINITY;
  const depthOf = new Map<Id, number>([[start, 0]]);
  let frontier: Id[] = [start];
  let truncated = false;

  for (let level = 1; level <= options.depth && frontier.length > 0; level++) {
    const next: Id[] = [];
    for (const node of frontier) {
      for (const neighbour of neighbours(node)) {
        if (depthOf.has(neighbour)) continue;
        if (depthOf.size >= maxNodes) {
          // PITFALL: returning here without the flag hides from the user that data is missing.
          truncated = true;
          return { depthOf, truncated };
        }
        depthOf.set(neighbour, level);
        next.push(neighbour);
      }
    }
    frontier = next;
  }
  return { depthOf, truncated };
}

/**
 * The part of a graph whose nodes are in `ids` (edges need both ends inside).
 * @example const small = induceSubgraph(graph, new Set([a, b]));
 */
export function induceSubgraph(graph: IdentityGraph, ids: ReadonlySet<string>): IdentityGraph {
  return {
    nodes: graph.nodes.filter((node) => ids.has(node.id)),
    edges: graph.edges.filter((edge) => ids.has(edge.personId) && ids.has(edge.identifierId)),
  };
}

/**
 * Joins two graphs. When both have the same node or edge id, the one from `b` wins
 * (it is newer, for example the result of "expand neighbours").
 * @example const bigger = unionGraphs(current, fetchedNeighbours);
 */
export function unionGraphs(a: IdentityGraph, b: IdentityGraph): IdentityGraph {
  const nodes = new Map<string, IdentityNode>();
  for (const node of a.nodes) nodes.set(node.id, node);
  for (const node of b.nodes) nodes.set(node.id, node);
  const edges = new Map<string, IdentityEdge>();
  for (const edge of a.edges) edges.set(edge.id, edge);
  for (const edge of b.edges) edges.set(edge.id, edge);
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

/** A patch that changes nothing. @example const p = emptyPatch(); */
export function emptyPatch(): GraphPatch {
  return { addNodes: [], removeNodes: [], addEdges: [], removeEdges: [] };
}

/**
 * Applies a patch and returns a NEW graph (the input is not changed).
 * Order: remove edges, remove nodes (and any edge still touching them), add nodes, add edges.
 * @example const next = applyPatch(graph, mergeResponse.patch);
 */
export function applyPatch(graph: IdentityGraph, patch: GraphPatch): IdentityGraph {
  const removedEdgeIds = new Set(patch.removeEdges.map((edge) => edge.id));
  const removedNodeIds = new Set<string>(patch.removeNodes.map((node) => node.id));

  const nodes = new Map<string, IdentityNode>();
  for (const node of graph.nodes) if (!removedNodeIds.has(node.id)) nodes.set(node.id, node);
  for (const node of patch.addNodes) nodes.set(node.id, node);

  const edges = new Map<string, IdentityEdge>();
  for (const edge of graph.edges) {
    if (removedEdgeIds.has(edge.id)) continue;
    // WHY: an edge to a removed node would point at nothing and crash a renderer.
    if (removedNodeIds.has(edge.personId) || removedNodeIds.has(edge.identifierId)) continue;
    edges.set(edge.id, edge);
  }
  for (const edge of patch.addEdges) {
    // A partial (client) graph may not hold both ends; only keep edges we can draw.
    if (nodes.has(edge.personId) && nodes.has(edge.identifierId)) edges.set(edge.id, edge);
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

/**
 * The patch that undoes `patch`: what was added is removed and the other way round.
 * @example applyPatch(applyPatch(g, p), invertPatch(p)) // same nodes and edges as g
 */
export function invertPatch(patch: GraphPatch): GraphPatch {
  return {
    addNodes: patch.removeNodes,
    removeNodes: patch.addNodes,
    addEdges: patch.removeEdges,
    removeEdges: patch.addEdges,
  };
}

/** Why a merge or split was refused. A discriminated union, so the UI can explain each case. */
export type IdentityOpError =
  | { readonly kind: 'not-found'; readonly id: string }
  | { readonly kind: 'not-a-person'; readonly id: string }
  | { readonly kind: 'same-person' }
  | { readonly kind: 'not-linked'; readonly identifierId: string }
  | { readonly kind: 'empty-selection' }
  | { readonly kind: 'already-exists'; readonly id: string };

function findPerson(graph: IdentityGraph, id: string): Result<PersonNode, IdentityOpError> {
  const node = graph.nodes.find((n) => n.id === id);
  if (!node) return err({ kind: 'not-found', id });
  if (node.kind !== 'person') return err({ kind: 'not-a-person', id });
  return ok(node);
}

export interface MergePlan {
  readonly patch: GraphPatch;
  readonly moved: IdentityNodeId[];
  readonly shared: IdentityNodeId[];
}

/**
 * Plans "these two profiles are the same person": every link of `mergeId` moves to `keepId`
 * (keeping its confidence and source), then `mergeId` is removed.
 * The graph must hold both people and ALL edges of `mergeId` (the server guarantees that).
 * @example
 * const plan = mergePersons(graph, keepId, mergeId);
 * if (plan.ok) graph = applyPatch(graph, plan.value.patch);
 */
export function mergePersons(
  graph: IdentityGraph,
  keepId: string,
  mergeId: string,
): Result<MergePlan, IdentityOpError> {
  if (keepId === mergeId) return err({ kind: 'same-person' });
  const keep = findPerson(graph, keepId);
  if (!keep.ok) return keep;
  const merged = findPerson(graph, mergeId);
  if (!merged.ok) return merged;

  const keepLinks = new Set<string>(graph.edges.filter((e) => e.personId === keepId).map((e) => e.identifierId));
  const patch = emptyPatch();
  const moved: IdentityNodeId[] = [];
  const shared: IdentityNodeId[] = [];
  for (const edge of graph.edges) {
    if (edge.personId !== mergeId) continue;
    patch.removeEdges.push(edge);
    if (keepLinks.has(edge.identifierId)) {
      // Both already had it (for example the same email): keep one link, the kept person's.
      shared.push(edge.identifierId);
    } else {
      moved.push(edge.identifierId);
      patch.addEdges.push({ ...edge, id: edgeKey(keep.value.id, edge.identifierId), personId: keep.value.id });
    }
  }
  patch.removeNodes.push(merged.value);
  return ok({ patch, moved, shared });
}

export interface SplitOptions {
  /** Identifiers that leave `personId` and go to the target. */
  readonly move: readonly string[];
  /** Identifiers that stay on `personId` AND are also linked to the target. */
  readonly keepShared?: readonly string[];
  /** The person that receives the identifiers. Must not exist in the graph yet. */
  readonly target: PersonNode;
}

/**
 * Plans "this profile is really two people": moves some identifiers to a new person.
 * New links copy the confidence and source of the old ones.
 * @example
 * const plan = splitPerson(graph, personId, { move: [deviceId], target: newPerson });
 */
export function splitPerson(
  graph: IdentityGraph,
  personId: string,
  options: SplitOptions,
): Result<{ readonly patch: GraphPatch }, IdentityOpError> {
  const person = findPerson(graph, personId);
  if (!person.ok) return person;
  const keepShared = options.keepShared ?? [];
  if (options.move.length + keepShared.length === 0) return err({ kind: 'empty-selection' });
  if (graph.nodes.some((node) => node.id === options.target.id)) {
    return err({ kind: 'already-exists', id: options.target.id });
  }

  const linkOf = new Map<string, IdentityEdge>();
  for (const edge of graph.edges) if (edge.personId === personId) linkOf.set(edge.identifierId, edge);

  const patch = emptyPatch();
  patch.addNodes.push(options.target);
  const relink = (identifierId: string, removeOld: boolean): IdentityOpError | null => {
    const edge = linkOf.get(identifierId);
    if (!edge) return { kind: 'not-linked', identifierId };
    if (removeOld) patch.removeEdges.push(edge);
    patch.addEdges.push({ ...edge, id: edgeKey(options.target.id, identifierId), personId: options.target.id });
    return null;
  };
  for (const id of options.move) {
    const problem = relink(id, true);
    if (problem) return err(problem);
  }
  for (const id of keepShared) {
    const problem = relink(id, false);
    if (problem) return err(problem);
  }
  return ok({ patch });
}

/**
 * The drawing type of a node: 'person' or the identifier type.
 * @example nodeTypeOf(node) // 'email'
 */
export function nodeTypeOf(node: IdentityNode): IdentityNodeType {
  return node.kind === 'person' ? 'person' : node.identifierType;
}

/**
 * Type guard for person nodes (narrows the union for the caller).
 * @example graph.nodes.filter(isPersonNode) // PersonNode[]
 */
export function isPersonNode(node: IdentityNode): node is PersonNode {
  return node.kind === 'person';
}

/**
 * Counts nodes per type, e.g. for a legend. Generic over the key function.
 * @example countBy(graph.nodes, (n) => n.kind) // Map { 'person' => 3, 'identifier' => 9 }
 */
export function countBy<T, K>(items: Iterable<T>, keyOf: (item: T) => K): Map<K, number> {
  const counts = new Map<K, number>();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

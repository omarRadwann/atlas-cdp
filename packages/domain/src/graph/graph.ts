/**
 * WHAT   Generic graph algorithms: `hasCycle`, `topologicalSort`, `connectedComponent`, `wouldCreateCycle`.
 * WHY    Pipelines must not loop (a cycle would run forever), they run in dependency order,
 *        and the identity graph asks "which identifiers belong to the same person?".
 * TOPIC  Algorithms: depth-first search, Kahn's algorithm, breadth-first search; generics.
 * HOW    A graph is an adjacency map: node id -> list of node ids it points to.
 *        `hasCycle` uses DFS with three colours (white, grey on the stack, black done);
 *        meeting a grey node again means a back edge, so a cycle.
 *        `topologicalSort` uses Kahn's algorithm: repeatedly take nodes with no incoming edges.
 *        `connectedComponent` is BFS that ignores edge direction.
 * TRADE-OFF  Recursive DFS is the clearest, but deep graphs can overflow the stack; we use an
 *        explicit stack instead. Adjacency maps cost memory for dense graphs (a matrix would not).
 * SAY IT "Cycle detection is DFS with a 'currently visiting' set; topological order is Kahn's algorithm."
 * SEE    apps/portal/src/features/pipelines, learn/react-flow/connection-validation
 */
import { err, ok, type Result } from '../core/result.ts';

/** Node id -> ids it points to. Works with any string-like id, including branded ids. */
export type Adjacency<Id extends string> = ReadonlyMap<Id, readonly Id[]>;

export interface Edge<Id extends string> {
  readonly source: Id;
  readonly target: Id;
}

/**
 * Builds an adjacency map from nodes and directed edges.
 * @example
 * const adj = buildAdjacency(['a', 'b'], [{ source: 'a', target: 'b' }]);
 */
export function buildAdjacency<Id extends string>(nodes: Iterable<Id>, edges: Iterable<Edge<Id>>): Map<Id, Id[]> {
  const adjacency = new Map<Id, Id[]>();
  for (const node of nodes) adjacency.set(node, []);
  for (const { source, target } of edges) {
    if (!adjacency.has(target)) adjacency.set(target, []);
    const list = adjacency.get(source);
    if (list) list.push(target);
    else adjacency.set(source, [target]);
  }
  return adjacency;
}

/**
 * True when the directed graph contains a cycle.
 * @example
 * hasCycle(new Map([['a', ['b']], ['b', ['a']]])); // true
 */
export function hasCycle<Id extends string>(adjacency: Adjacency<Id>): boolean {
  const DONE = 2;
  const ON_STACK = 1;
  const color = new Map<Id, number>();

  for (const start of adjacency.keys()) {
    if (color.has(start)) continue;
    // Explicit stack of [node, index of next neighbour to visit].
    const stack: [Id, number][] = [[start, 0]];
    color.set(start, ON_STACK);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      if (!frame) break;
      const [node, i] = frame;
      const neighbours = adjacency.get(node) ?? [];
      const next = neighbours[i];
      if (next === undefined) {
        color.set(node, DONE);
        stack.pop();
        continue;
      }
      frame[1] = i + 1;
      const c = color.get(next);
      if (c === ON_STACK) return true; // back edge
      if (c === undefined) {
        color.set(next, ON_STACK);
        stack.push([next, 0]);
      }
    }
  }
  return false;
}

export interface CycleError<Id extends string> {
  readonly kind: 'cycle';
  /** Nodes that could not be ordered because they are on or behind a cycle. */
  readonly remaining: readonly Id[];
}

/**
 * Orders nodes so every edge goes from earlier to later (Kahn's algorithm).
 * @example
 * const r = topologicalSort(adj);
 * if (r.ok) run(r.value);
 */
export function topologicalSort<Id extends string>(adjacency: Adjacency<Id>): Result<Id[], CycleError<Id>> {
  const inDegree = new Map<Id, number>();
  for (const node of adjacency.keys()) inDegree.set(node, inDegree.get(node) ?? 0);
  for (const targets of adjacency.values()) {
    for (const t of targets) inDegree.set(t, (inDegree.get(t) ?? 0) + 1);
  }
  const queue: Id[] = [];
  for (const [node, degree] of inDegree) if (degree === 0) queue.push(node);

  const order: Id[] = [];
  // for...of over an array also visits items pushed during the loop, so it works as a queue.
  for (const node of queue) {
    order.push(node);
    for (const t of adjacency.get(node) ?? []) {
      const d = (inDegree.get(t) ?? 0) - 1;
      inDegree.set(t, d);
      if (d === 0) queue.push(t);
    }
  }
  if (order.length < inDegree.size) {
    const placed = new Set(order);
    return err({ kind: 'cycle', remaining: [...inDegree.keys()].filter((n) => !placed.has(n)) });
  }
  return ok(order);
}

/**
 * All nodes reachable from `start`, ignoring edge direction (BFS). Includes `start`.
 * @example
 * connectedComponent(adj, 'email-1'); // Set { 'email-1', 'phone-3', ... }
 */
export function connectedComponent<Id extends string>(adjacency: Adjacency<Id>, start: Id): Set<Id> {
  // WHY build an undirected view: "same person" does not care which way an edge points.
  const undirected = new Map<Id, Id[]>();
  const link = (a: Id, b: Id) => {
    const list = undirected.get(a);
    if (list) list.push(b);
    else undirected.set(a, [b]);
  };
  for (const [source, targets] of adjacency) {
    for (const target of targets) {
      link(source, target);
      link(target, source);
    }
  }
  const seen = new Set<Id>([start]);
  const queue: Id[] = [start];
  for (const node of queue) {
    for (const next of undirected.get(node) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/**
 * True when adding the edge source -> target would create a cycle
 * (that is, when source is already reachable from target).
 * @example
 * if (wouldCreateCycle(adj, 'filter', 'source')) rejectConnection();
 */
export function wouldCreateCycle<Id extends string>(adjacency: Adjacency<Id>, source: Id, target: Id): boolean {
  if (source === target) return true;
  const seen = new Set<Id>([target]);
  const stack: Id[] = [target];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === undefined) break;
    for (const next of adjacency.get(node) ?? []) {
      if (next === source) return true;
      if (!seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return false;
}

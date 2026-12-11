/**
 * WHAT   Unit tests for the graph algorithms.
 * TOPIC  Testing: pure algorithms with small hand-made graphs.
 */
import { describe, expect, it } from 'vitest';
import { buildAdjacency, connectedComponent, hasCycle, topologicalSort, wouldCreateCycle } from './graph.ts';

const e = (source: string, target: string) => ({ source, target });

describe('hasCycle', () => {
  it('finds no cycle in a DAG', () => {
    expect(hasCycle(buildAdjacency(['a', 'b', 'c'], [e('a', 'b'), e('b', 'c'), e('a', 'c')]))).toBe(false);
  });
  it('finds a cycle', () => {
    expect(hasCycle(buildAdjacency(['a', 'b', 'c'], [e('a', 'b'), e('b', 'c'), e('c', 'a')]))).toBe(true);
  });
  it('finds a self loop', () => {
    expect(hasCycle(buildAdjacency(['a'], [e('a', 'a')]))).toBe(true);
  });
  it('handles a deep chain without stack overflow', () => {
    const nodes = Array.from({ length: 20000 }, (_, i) => `n${String(i)}`);
    const edges = nodes.slice(1).map((n, i) => e(nodes[i] ?? '', n));
    expect(hasCycle(buildAdjacency(nodes, edges))).toBe(false);
  });
});

describe('topologicalSort', () => {
  it('orders a DAG so every edge goes forward', () => {
    const adj = buildAdjacency(['c', 'b', 'a'], [e('a', 'b'), e('b', 'c')]);
    const r = topologicalSort(adj);
    expect(r).toEqual({ ok: true, value: ['a', 'b', 'c'] });
  });
  it('returns a cycle error with the remaining nodes', () => {
    const adj = buildAdjacency(['a', 'b', 'c'], [e('a', 'b'), e('b', 'c'), e('c', 'b')]);
    const r = topologicalSort(adj);
    expect(r.ok).toBe(false);
    if (!r.ok) expect([...r.error.remaining].sort()).toEqual(['b', 'c']);
  });
});

describe('connectedComponent', () => {
  it('follows edges in both directions', () => {
    const adj = buildAdjacency(['a', 'b', 'c', 'x'], [e('a', 'b'), e('c', 'b')]);
    expect(connectedComponent(adj, 'c')).toEqual(new Set(['a', 'b', 'c']));
    expect(connectedComponent(adj, 'x')).toEqual(new Set(['x']));
  });
});

describe('wouldCreateCycle', () => {
  it('detects a connection that closes a loop', () => {
    const adj = buildAdjacency(['a', 'b', 'c'], [e('a', 'b'), e('b', 'c')]);
    expect(wouldCreateCycle(adj, 'c', 'a')).toBe(true);
    expect(wouldCreateCycle(adj, 'a', 'c')).toBe(false);
    expect(wouldCreateCycle(adj, 'a', 'a')).toBe(true);
  });
});

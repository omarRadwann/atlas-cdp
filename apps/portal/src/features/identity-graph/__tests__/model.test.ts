/**
 * WHAT   Unit tests for the renderer-independent model: converting graphs, keyboard
 *        navigation between nodes, node search, and the three layout strategies.
 * WHY    Both renderers share these pieces. If they are right here, they are right in both.
 * TOPIC  Testing pure functions; the Strategy pattern (every layout meets one contract).
 * HOW    One small identity graph (two people sharing a tablet) and a few hand-placed points.
 *        The layout test loops over every registered strategy, so a new layout is tested
 *        automatically.
 * TRADE-OFF  We check properties (finite numbers, root placement, RTL mirroring), not exact
 *        coordinates, so tuning a layout does not break the tests.
 * SAY IT "Test properties of a layout, not its pixels; then any tuning keeps the tests green."
 * SEE    ../model, ../layout
 */
import { makeCustomerId, makeIdentityNodeId } from '@atlas/domain';
import { edgeKey, type IdentityGraph, type IdentityNode } from '@atlas/domain/identity-graph';
import { describe, expect, it } from 'vitest';
import { LAYOUTS, isLayoutId } from '../layout/registry.ts';
import { LAYOUT_IDS } from '../layout/types.ts';
import { directionFromKey, nearestNode, nextNodeInDirection } from '../model/keyboard-nav.ts';
import { fromIdentityGraph, fromSample, positionAt } from '../model/render-graph.ts';
import { searchNodes } from '../model/search.ts';

const id = makeIdentityNodeId;

/** Aisha and Omar share a tablet. Aisha also has an email; Omar a phone. */
function smallGraph(): IdentityGraph {
  const aisha: IdentityNode = {
    kind: 'person',
    id: id('idn_person_a'),
    customerId: makeCustomerId('cus_000001'),
    name: 'Aisha Example',
  };
  const omar: IdentityNode = {
    kind: 'person',
    id: id('idn_person_b'),
    customerId: makeCustomerId('cus_000002'),
    name: 'Omar Sample',
  };
  const base = { kind: 'identifier' as const, firstSeenAt: '2026-01-01T00:00:00.000Z', shared: false };
  const email: IdentityNode = { ...base, id: id('idn_email'), identifierType: 'email', value: 'aisha@example.test' };
  const tablet: IdentityNode = {
    ...base,
    id: id('idn_tablet'),
    identifierType: 'device',
    value: 'Home tablet',
    shared: true,
  };
  const phone: IdentityNode = { ...base, id: id('idn_phone'), identifierType: 'phone', value: '+20 100 000 0000' };
  const edge = (p: IdentityNode, i: IdentityNode, confidence: number) => ({
    id: edgeKey(p.id, i.id),
    personId: p.id,
    identifierId: i.id,
    confidence,
    source: 'login' as const,
  });
  return {
    nodes: [aisha, omar, email, tablet, phone],
    edges: [edge(aisha, email, 0.95), edge(aisha, tablet, 0.5), edge(omar, tablet, 0.55), edge(omar, phone, 0.9)],
  };
}

describe('render graph', () => {
  it('converts the domain graph to index-based links', () => {
    const rg = fromIdentityGraph(smallGraph());
    expect(rg.nodes.map((n) => n.type)).toEqual(['person', 'person', 'email', 'device', 'phone']);
    expect(rg.links).toHaveLength(4);
    expect(rg.links[0]).toMatchObject({ source: 0, target: 2, confidence: 0.95 });
    expect(rg.indexOf.get('idn_tablet')).toBe(3);
  });

  it('skips edges whose other end is not loaded', () => {
    const graph = smallGraph();
    const rg = fromIdentityGraph({ nodes: graph.nodes.slice(0, 3), edges: graph.edges });
    expect(rg.links).toHaveLength(1);
  });

  it('cuts a sample to a node limit and drops links that leave it', () => {
    const sample = {
      nodes: [
        { id: 'a', type: 'person' as const, label: 'A' },
        { id: 'b', type: 'email' as const, label: 'B' },
        { id: 'c', type: 'phone' as const, label: 'C' },
      ],
      links: [
        [0, 1, 0.9],
        [0, 2, 0.8],
      ] as [number, number, number][],
    };
    const rg = fromSample(sample, 2);
    expect(rg.nodes).toHaveLength(2);
    expect(rg.links).toEqual([{ source: 0, target: 1, confidence: 0.9 }]);
  });

  it('reads positions safely', () => {
    expect(positionAt(new Float32Array([1, 2]), 0)).toEqual({ x: 1, y: 2 });
    expect(positionAt(new Float32Array([1, 2]), 1)).toBeNull();
  });
});

describe('keyboard navigation', () => {
  //   1
  // 3 0 2
  //   4
  const positions = new Float32Array([0, 0, 0, -100, 100, 0, -100, 0, 0, 100]);

  it('maps arrow keys to directions', () => {
    expect(directionFromKey('ArrowLeft')).toBe('left');
    expect(directionFromKey('Enter')).toBeNull();
  });

  it('moves to the node in the pressed direction', () => {
    expect(nextNodeInDirection(positions, 5, 0, 'up')).toBe(1);
    expect(nextNodeInDirection(positions, 5, 0, 'right')).toBe(2);
    expect(nextNodeInDirection(positions, 5, 0, 'left')).toBe(3);
    expect(nextNodeInDirection(positions, 5, 0, 'down')).toBe(4);
  });

  it('returns null at the edge of the graph', () => {
    expect(nextNodeInDirection(positions, 5, 2, 'right')).toBeNull();
  });

  it('prefers a node straight ahead over a closer one off to the side', () => {
    // From 0 going right: node 1 is near but 40 units down; node 2 is further but in line.
    const p = new Float32Array([0, 0, 50, 40, 120, 0]);
    expect(nextNodeInDirection(p, 3, 0, 'right')).toBe(2);
  });

  it('finds the node nearest a point', () => {
    expect(nearestNode(positions, 5, 90, 10)).toBe(2);
    expect(nearestNode(new Float32Array(0), 0, 0, 0)).toBeNull();
  });
});

describe('searchNodes', () => {
  const rg = fromIdentityGraph(smallGraph());

  it('ranks prefix matches before matches inside the label', () => {
    const hits = searchNodes(rg.nodes, 'a', 'en');
    // "Aisha Example" and "aisha@example.test" start with "a"; "Omar Sample" only contains it.
    expect(hits.slice(0, 2).map((h) => h.node.id)).toEqual(['idn_person_a', 'idn_email']);
    expect(hits.map((h) => h.node.id)).toContain('idn_person_b');
  });

  it('matches node ids as a last resort and ignores case', () => {
    expect(searchNodes(rg.nodes, 'IDN_PHONE', 'en').map((h) => h.node.id)).toEqual(['idn_phone']);
  });

  it('returns nothing for blank text and respects the limit', () => {
    expect(searchNodes(rg.nodes, '   ', 'en')).toEqual([]);
    expect(searchNodes(rg.nodes, 'e', 'en', 2)).toHaveLength(2);
  });
});

describe('layout strategies', () => {
  const rg = fromIdentityGraph(smallGraph());
  const input = (direction: 'ltr' | 'rtl') => ({
    nodeCount: rg.nodes.length,
    links: rg.links,
    rootIndex: 0,
    direction,
    spacing: 'cards' as const,
  });

  it.each(LAYOUT_IDS)('%s gives every node a finite, distinct position', (layoutId) => {
    const positions = LAYOUTS[layoutId].layout(input('ltr'));
    expect(positions).toHaveLength(rg.nodes.length * 2);
    expect([...positions].every(Number.isFinite)).toBe(true);
    const points = new Set<string>();
    for (let i = 0; i < rg.nodes.length; i++)
      points.add(`${String(Math.round(positions[i * 2] ?? 0))},${String(Math.round(positions[i * 2 + 1] ?? 0))}`);
    expect(points.size).toBe(rg.nodes.length);
  });

  it.each(LAYOUT_IDS)('%s handles an empty graph', (layoutId) => {
    expect(LAYOUTS[layoutId].layout({ ...input('ltr'), nodeCount: 0, links: [] })).toHaveLength(0);
  });

  it('radial puts the root in the centre', () => {
    const positions = LAYOUTS.radial.layout(input('ltr'));
    expect(positions[0]).toBeCloseTo(0);
    expect(positions[1]).toBeCloseTo(0);
  });

  it('layered (dagre) flows with the reading direction', () => {
    const ltr = LAYOUTS.dagre.layout(input('ltr'));
    const rtl = LAYOUTS.dagre.layout(input('rtl'));
    // Node 2 (the email) is one hop from the root.
    expect((ltr[4] ?? 0) - (ltr[0] ?? 0)).toBeGreaterThan(0);
    expect((rtl[4] ?? 0) - (rtl[0] ?? 0)).toBeLessThan(0);
  });

  it('narrows URL values to layout ids', () => {
    expect(isLayoutId('radial')).toBe(true);
    expect(isLayoutId('spiral')).toBe(false);
    expect(isLayoutId(null)).toBe(false);
  });
});

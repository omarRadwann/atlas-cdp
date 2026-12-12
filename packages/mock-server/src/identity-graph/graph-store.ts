/**
 * WHAT   The identity graph "table" of the mock back end: a huge graph generated on demand,
 *        plus a small overlay that remembers merges and splits.
 * WHY    100,000 customers with 2-6 identifiers each, plus shared devices, is about half a
 *        million nodes. Building that up front would freeze the page. But the graph must
 *        still be stable (the same on every load) and editable (merge and split).
 * TOPIC  Lazy generation by id; deterministic data; overlay (copy-on-write) for edits;
 *        BFS over a graph that is never fully in memory.
 * HOW    - Every node id tells us how to build the node: `idn_person_000042` is customer 42,
 *          `idn_41_3` is identifier 3 of customer index 41, `idn_home_13` is a home tablet
 *          shared by customers 39-41, `idn_card_7` is a family loyalty card shared by
 *          customers 7 and 50,007. So `baseNode(id)` and `baseEdges(id)` need no storage.
 *        - Edits are stored as an overlay: removed edges/nodes and added edges/people.
 *          `edgesOf(id)` = base edges minus removed, plus added.
 *        - Merge and split call the SAME pure functions as the client
 *          (`mergePersons`, `splitPerson` from `@atlas/domain/identity-graph`) on a tiny
 *          local graph, then write the returned patch into the overlay.
 * TRADE-OFF  Ids that encode their meaning are easy to generate and parse, but a real system
 *        would use opaque ids and a graph database. The overlay grows with every edit; fine
 *        for a demo session, not for years of edits.
 * SAY IT "The base graph is a pure function of the id; edits live in a small overlay on top."
 * SEE    packages/mock-server/src/db/customers.ts, packages/domain/src/identity-graph/graph-ops.ts
 */
import {
  hasPermission,
  makeIdentityNodeId,
  maskEmail,
  maskPhone,
  type IdentityNodeId,
  type Result,
  type Session,
} from '@atlas/domain';
import {
  edgeKey,
  expandNeighbourhood,
  mergePersons,
  splitPerson,
  type GraphPatch,
  type GraphSample,
  type IdentifierNode,
  type IdentityEdge,
  type IdentityGraph,
  type IdentityNode,
  type IdentityOpError,
  type MatchSource,
  type PersonNode,
} from '@atlas/domain/identity-graph';
import { CUSTOMER_COUNT, getCustomer } from '../db/customers.ts';
import { REFERENCE_DATE, hashInt } from '../db/seed.ts';

const DAY_MS = 86_400_000;
/** Customers per shared home tablet. */
const HOUSEHOLD_SIZE = 3;
/** A family card links customer f and customer f + FAMILY_OFFSET. */
const FAMILY_OFFSET = 50_000;

// --- ids -----------------------------------------------------------------------------

/** Person node id for a customer index. @example personIdAt(0) // 'idn_person_000001' */
export function personIdAt(index: number): IdentityNodeId {
  return makeIdentityNodeId(`idn_person_${String(index + 1).padStart(6, '0')}`);
}

/** Customer index of a person id, or null. @example customerIndexOfPerson('idn_person_000001') // 0 */
export function customerIndexOfPerson(id: string): number | null {
  const match = /^idn_person_(\d{6})$/.exec(id);
  if (!match?.[1]) return null;
  const index = Number(match[1]) - 1;
  return index >= 0 && index < CUSTOMER_COUNT ? index : null;
}

type ParsedId =
  | { kind: 'person'; index: number }
  | { kind: 'own'; index: number }
  | { kind: 'home'; group: number }
  | { kind: 'card'; group: number }
  | { kind: 'created' }
  | { kind: 'unknown' };

function parseId(id: string): ParsedId {
  const personIndex = customerIndexOfPerson(id);
  if (personIndex !== null) return { kind: 'person', index: personIndex };
  if (id.startsWith('idn_person_new_')) return { kind: 'created' };
  const own = /^idn_(\d+)_(\d+)$/.exec(id);
  if (own?.[1]) return { kind: 'own', index: Number(own[1]) };
  const home = /^idn_home_(\d+)$/.exec(id);
  if (home?.[1]) return { kind: 'home', group: Number(home[1]) };
  const card = /^idn_card_(\d+)$/.exec(id);
  if (card?.[1]) return { kind: 'card', group: Number(card[1]) };
  return { kind: 'unknown' };
}

// --- the generated (base) graph ------------------------------------------------------

const householdExists = (group: number) =>
  group * HOUSEHOLD_SIZE < CUSTOMER_COUNT && hashInt(group + 7_000_000) % 100 < 45;
const familyExists = (group: number) => group < FAMILY_OFFSET && hashInt(group + 9_000_000) % 100 < 25;

/** A stable confidence between `min` and `min + spread`, rounded to 2 decimals. */
function confidence(seed: number, min: number, spread: number): number {
  return Math.round((min + ((hashInt(seed) % 1000) / 1000) * spread) * 100) / 100;
}

const OWN_LINK: Record<IdentifierNode['identifierType'], { source: MatchSource; min: number; spread: number }> = {
  email: { source: 'login', min: 0.95, spread: 0.05 },
  phone: { source: 'crm-import', min: 0.9, spread: 0.09 },
  device: { source: 'device-graph', min: 0.7, spread: 0.25 },
  cookie: { source: 'web-cookie', min: 0.4, spread: 0.35 },
  loyaltyId: { source: 'loyalty-program', min: 0.97, spread: 0.03 },
};

function edge(personId: IdentityNodeId, identifierId: IdentityNodeId, source: MatchSource, conf: number): IdentityEdge {
  return { id: edgeKey(personId, identifierId), personId, identifierId, confidence: conf, source };
}

function baseNode(id: string): IdentityNode | null {
  const parsed = parseId(id);
  switch (parsed.kind) {
    case 'person': {
      const customer = getCustomer(parsed.index);
      if (!customer) return null;
      return {
        kind: 'person',
        id: personIdAt(parsed.index),
        customerId: customer.id,
        name: `${customer.firstName} ${customer.lastName}`,
      };
    }
    case 'own': {
      const found = getCustomer(parsed.index)?.identifiers.find((identifier) => identifier.id === id);
      if (!found) return null;
      return {
        kind: 'identifier',
        id: found.id,
        identifierType: found.type,
        value: found.value,
        firstSeenAt: found.firstSeenAt,
        shared: false,
      };
    }
    case 'home':
      if (!householdExists(parsed.group)) return null;
      return {
        kind: 'identifier',
        id: makeIdentityNodeId(id),
        identifierType: 'device',
        value: `home-tablet-${String(parsed.group).padStart(5, '0')}`,
        firstSeenAt: new Date(REFERENCE_DATE.getTime() - (hashInt(parsed.group) % 400) * DAY_MS).toISOString(),
        shared: true,
      };
    case 'card':
      if (!familyExists(parsed.group)) return null;
      return {
        kind: 'identifier',
        id: makeIdentityNodeId(id),
        identifierType: 'loyaltyId',
        value: `LY-F${String(parsed.group).padStart(5, '0')}`,
        firstSeenAt: new Date(REFERENCE_DATE.getTime() - (hashInt(parsed.group + 3) % 600) * DAY_MS).toISOString(),
        shared: true,
      };
    case 'created':
    case 'unknown':
      return null;
  }
}

function baseEdges(id: string): IdentityEdge[] {
  const parsed = parseId(id);
  switch (parsed.kind) {
    case 'person': {
      const customer = getCustomer(parsed.index);
      if (!customer) return [];
      const personId = personIdAt(parsed.index);
      const edges = customer.identifiers.map((identifier, k) => {
        const rule = OWN_LINK[identifier.type];
        return edge(personId, identifier.id, rule.source, confidence(parsed.index * 8 + k, rule.min, rule.spread));
      });
      const home = Math.floor(parsed.index / HOUSEHOLD_SIZE);
      if (householdExists(home)) {
        edges.push(
          edge(
            personId,
            makeIdentityNodeId(`idn_home_${String(home)}`),
            'device-graph',
            confidence(parsed.index + 11, 0.5, 0.35),
          ),
        );
      }
      const family = parsed.index % FAMILY_OFFSET;
      if (familyExists(family)) {
        edges.push(
          edge(
            personId,
            makeIdentityNodeId(`idn_card_${String(family)}`),
            'loyalty-program',
            confidence(parsed.index + 13, 0.8, 0.15),
          ),
        );
      }
      return edges;
    }
    case 'own': {
      return baseEdges(personIdAt(parsed.index)).filter((e) => e.identifierId === id);
    }
    case 'home': {
      if (!householdExists(parsed.group)) return [];
      const members: IdentityEdge[] = [];
      for (let k = 0; k < HOUSEHOLD_SIZE; k++) {
        const index = parsed.group * HOUSEHOLD_SIZE + k;
        if (index < CUSTOMER_COUNT) members.push(...baseEdges(personIdAt(index)).filter((e) => e.identifierId === id));
      }
      return members;
    }
    case 'card': {
      if (!familyExists(parsed.group)) return [];
      return [parsed.group, parsed.group + FAMILY_OFFSET].flatMap((index) =>
        index < CUSTOMER_COUNT ? baseEdges(personIdAt(index)).filter((e) => e.identifierId === id) : [],
      );
    }
    case 'created':
    case 'unknown':
      return [];
  }
}

// --- the overlay (edits) -------------------------------------------------------------

const removedEdges = new Set<string>();
const addedEdges = new Map<string, IdentityEdge>();
const removedNodes = new Set<string>();
const createdPersons = new Map<string, PersonNode>();
let nextCreated = 1;
/** Bumped on every edit, so cached samples are rebuilt. */
let version = 0;

/** Forgets all merges and splits (tests call this between cases). @example resetIdentityGraph() */
export function resetIdentityGraph(): void {
  removedEdges.clear();
  addedEdges.clear();
  removedNodes.clear();
  createdPersons.clear();
  nextCreated = 1;
  version++;
  sampleCache.clear();
}

/**
 * A node as it is now (base + edits), or null when it does not exist.
 * @example getNode('idn_person_000001')
 */
export function getNode(id: string): IdentityNode | null {
  if (removedNodes.has(id)) return null;
  return createdPersons.get(id) ?? baseNode(id);
}

/**
 * Every edge that touches `id`, as it is now.
 * @example edgesOf('idn_home_0').length // 3 people share this tablet
 */
export function edgesOf(id: string): IdentityEdge[] {
  if (getNode(id) === null) return [];
  const result: IdentityEdge[] = [];
  for (const e of baseEdges(id)) {
    if (removedEdges.has(e.id) || addedEdges.has(e.id)) continue;
    if (removedNodes.has(e.personId) || removedNodes.has(e.identifierId)) continue;
    result.push(e);
  }
  // The overlay is small (one entry per edited link), so a scan is fine here.
  for (const e of addedEdges.values()) if (e.personId === id || e.identifierId === id) result.push(e);
  return result;
}

function neighbourIds(id: IdentityNodeId): IdentityNodeId[] {
  return edgesOf(id).map((e) => (e.personId === id ? e.identifierId : e.personId));
}

/** The nodes in `ids` and every edge between them. */
function graphOf(ids: Iterable<string>): IdentityGraph {
  const keep = new Set(ids);
  const nodes: IdentityNode[] = [];
  const edges = new Map<string, IdentityEdge>();
  for (const id of keep) {
    const node = getNode(id);
    if (!node) continue;
    nodes.push(node);
    for (const e of edgesOf(id)) if (keep.has(e.personId) && keep.has(e.identifierId)) edges.set(e.id, e);
  }
  return { nodes, edges: [...edges.values()] };
}

/**
 * The neighbourhood of a node: BFS up to `depth` hops and `maxNodes` nodes.
 * @example neighbourhood(personIdAt(0), 2, 200)
 */
export function neighbourhood(
  rootId: IdentityNodeId,
  depth: number,
  maxNodes: number,
): { graph: IdentityGraph; truncated: boolean } {
  const { depthOf, truncated } = expandNeighbourhood(rootId, neighbourIds, { depth, maxNodes });
  return { graph: graphOf(depthOf.keys()), truncated };
}

/** A node and its direct neighbours. @example directNeighbours(id) */
export function directNeighbours(id: IdentityNodeId): IdentityGraph {
  return graphOf([id, ...neighbourIds(id)]);
}

/** A person, its identifiers and its edges: the smallest graph merge and split need. */
function personGraph(...personIds: string[]): IdentityGraph {
  const ids = new Set<string>();
  for (const personId of personIds) {
    ids.add(personId);
    for (const e of edgesOf(personId)) ids.add(e.identifierId);
  }
  // Other people who share an identifier are not in `ids`, so their edges are left out.
  return graphOf(ids);
}

function applyToOverlay(patch: GraphPatch): void {
  for (const e of patch.removeEdges) {
    addedEdges.delete(e.id);
    removedEdges.add(e.id);
  }
  for (const node of patch.removeNodes) {
    if (createdPersons.has(node.id)) createdPersons.delete(node.id);
    else removedNodes.add(node.id);
  }
  for (const node of patch.addNodes) {
    if (node.kind !== 'person') continue;
    // Restoring a generated person (undo of a merge) just un-hides it.
    if (removedNodes.has(node.id) && baseNode(node.id)) removedNodes.delete(node.id);
    else createdPersons.set(node.id, node);
  }
  for (const e of patch.addEdges) {
    removedEdges.delete(e.id);
    addedEdges.set(e.id, e);
  }
  version++;
  sampleCache.clear();
}

/**
 * Merges person `mergeId` into `keepId` and stores the result.
 * @example const result = mergeInStore(a, b); if (result.ok) send(result.value.patch);
 */
export function mergeInStore(keepId: string, mergeId: string) {
  const plan = mergePersons(personGraph(keepId, mergeId), keepId, mergeId);
  if (plan.ok) applyToOverlay(plan.value.patch);
  return plan;
}

/**
 * Splits identifiers off `personId` into `target` (or a new profile) and stores the result.
 * @example splitInStore(personId, [deviceId], [], undefined)
 */
export function splitInStore(
  personId: string,
  move: readonly string[],
  keepShared: readonly string[],
  target: PersonNode | undefined,
): Result<{ patch: GraphPatch; target: PersonNode }, IdentityOpError> {
  if (target && getNode(target.id) !== null) {
    return { ok: false, error: { kind: 'already-exists', id: target.id } };
  }
  const n = nextCreated;
  const person: PersonNode = target ?? {
    kind: 'person',
    id: makeIdentityNodeId(`idn_person_new_${String(n)}`),
    customerId: null,
    name: `Split profile ${String(n)}`,
  };
  const plan = splitPerson(personGraph(personId), personId, { move, keepShared, target: person });
  if (!plan.ok) return plan;
  if (!target) nextCreated++;
  applyToOverlay(plan.value.patch);
  return { ok: true, value: { patch: plan.value.patch, target: person } };
}

// --- masking -------------------------------------------------------------------------

/** Masks email and phone values unless the session has `pii:read`. @example maskNode(node, session) */
export function maskNode<N extends IdentityNode>(node: N, session: Session | null): N {
  if (node.kind !== 'identifier') return node;
  if (session && hasPermission(session.permissions, 'pii:read')) return node;
  if (node.identifierType === 'email') return { ...node, value: maskEmail(node.value) };
  if (node.identifierType === 'phone') return { ...node, value: maskPhone(node.value) };
  return node;
}

/** Masks every node of a graph. @example maskGraph(graph, session) */
export function maskGraph(graph: IdentityGraph, session: Session | null): IdentityGraph {
  return { nodes: graph.nodes.map((node) => maskNode(node, session)), edges: graph.edges };
}

/** Masks every node of a patch. @example maskPatch(patch, session) */
export function maskPatch(patch: GraphPatch, session: Session | null): GraphPatch {
  return {
    ...patch,
    addNodes: patch.addNodes.map((node) => maskNode(node, session)),
    removeNodes: patch.removeNodes.map((node) => maskNode(node, session)),
  };
}

// --- the big sample ------------------------------------------------------------------

const sampleCache = new Map<string, GraphSample>();

/**
 * A graph of about `size` nodes in the compact sample shape: people from the start of the
 * customer table with their identifiers and shared devices.
 * @example buildSample(5000, session).nodes.length // 5000
 */
export function buildSample(size: number, session: Session | null): GraphSample {
  const pii = session !== null && hasPermission(session.permissions, 'pii:read');
  const cacheKey = `${String(size)}:${String(pii)}:${String(version)}`;
  const cached = sampleCache.get(cacheKey);
  if (cached) return cached;

  const indexOf = new Map<string, number>();
  const nodes: GraphSample['nodes'] = [];
  const pending: IdentityEdge[] = [];
  const add = (node: IdentityNode) => {
    if (indexOf.has(node.id)) return;
    indexOf.set(node.id, nodes.length);
    const masked = maskNode(node, session);
    nodes.push(
      masked.kind === 'person'
        ? { id: masked.id, type: 'person', label: masked.name }
        : { id: masked.id, type: masked.identifierType, label: masked.value },
    );
  };

  for (let index = 0; index < CUSTOMER_COUNT && nodes.length < size; index++) {
    const person = getNode(personIdAt(index));
    if (!person) continue; // merged away
    const links = edgesOf(person.id);
    // WHY check first: never cut a person off from its identifiers at the size limit.
    if (nodes.length + 1 + links.length > size && nodes.length > 0) break;
    add(person);
    for (const e of links) {
      const identifier = getNode(e.identifierId);
      if (!identifier) continue;
      add(identifier);
      pending.push(e);
    }
  }
  for (const person of createdPersons.values()) {
    // Profiles made by a split belong to the sample if their identifiers are in it.
    const links = edgesOf(person.id).filter((e) => indexOf.has(e.identifierId));
    if (links.length > 0 && nodes.length < size) {
      add(person);
      pending.push(...links);
    }
  }

  const seen = new Set<string>();
  const links: GraphSample['links'] = [];
  for (const e of pending) {
    const s = indexOf.get(e.personId);
    const t = indexOf.get(e.identifierId);
    if (s === undefined || t === undefined || seen.has(e.id)) continue;
    seen.add(e.id);
    links.push([s, t, e.confidence]);
  }
  const sample = { nodes, links };
  sampleCache.set(cacheKey, sample);
  return sample;
}

/**
 * WHAT   The identity graph data model: person nodes, identifier nodes, edges with a
 *        confidence and a source, plus the request and response shapes of the identity API.
 * WHY    A CDP must answer "are these emails, phones and devices the same person?". The
 *        answer is a graph. Client and mock server both import these schemas, so they can
 *        never disagree about the contract.
 * TOPIC  zod: discriminated unions as the single source of types; branded ids; API contracts.
 * HOW    - A node is a discriminated union on `kind`: `person` or `identifier`.
 *        - The graph is bipartite: every edge joins one person to one identifier. Two people
 *          are "linked" when they share an identifier (for example a home tablet).
 *        - An edge says how sure we are (`confidence`, 0 to 1) and where the link came from
 *          (`source`, for example a login or a CRM import).
 *        - The 5,000-node sample uses a compact shape (index-based links) because it is big.
 * TRADE-OFF  A bipartite graph is simple to reason about (merge and split only move edges),
 *        but it cannot say "person A is the parent of person B". Real CDPs sometimes add
 *        person-to-person edges for households; we model households as a shared identifier.
 * SAY IT "The schema is the contract: one zod definition gives the run-time check on both sides and the static type."
 * SEE    packages/domain/src/identity-graph/graph-ops.ts, packages/mock-server/src/identity-graph/handlers.ts,
 *        learn/typescript/discriminated-unions
 */
import { z } from 'zod';
import { CustomerIdSchema, IdentityNodeIdSchema } from '../core/brand.ts';
import { IDENTIFIER_TYPES } from '../entities/customer.ts';

/** Every kind of thing we draw: a person, or one of the identifier types. */
export const IDENTITY_NODE_TYPES = ['person', ...IDENTIFIER_TYPES] as const;
export const IdentityNodeTypeSchema = z.enum(IDENTITY_NODE_TYPES);
export type IdentityNodeType = z.infer<typeof IdentityNodeTypeSchema>;

/** Where a link between a person and an identifier came from. */
export const MATCH_SOURCES = [
  'login',
  'crm-import',
  'device-graph',
  'web-cookie',
  'loyalty-program',
  'manual',
] as const;
export const MatchSourceSchema = z.enum(MATCH_SOURCES);
export type MatchSource = z.infer<typeof MatchSourceSchema>;

/** A resolved person (a profile). `customerId` is null for a profile created by a split. */
export const PersonNodeSchema = z.object({
  kind: z.literal('person'),
  id: IdentityNodeIdSchema,
  customerId: CustomerIdSchema.nullable(),
  name: z.string(),
});
export type PersonNode = z.infer<typeof PersonNodeSchema>;

/** One way to recognise someone. `shared` is true when more than one person may use it. */
export const IdentifierNodeSchema = z.object({
  kind: z.literal('identifier'),
  id: IdentityNodeIdSchema,
  identifierType: z.enum(IDENTIFIER_TYPES),
  /** The value, already masked by the server when the caller lacks `pii:read`. */
  value: z.string(),
  firstSeenAt: z.iso.datetime(),
  shared: z.boolean(),
});
export type IdentifierNode = z.infer<typeof IdentifierNodeSchema>;

/** A graph node. Narrow it with `node.kind === 'person'`. */
export const IdentityNodeSchema = z.discriminatedUnion('kind', [PersonNodeSchema, IdentifierNodeSchema]);
export type IdentityNode = z.infer<typeof IdentityNodeSchema>;

/** A link between a person and an identifier. The id is `edgeKey(personId, identifierId)`. */
export const IdentityEdgeSchema = z.object({
  id: z.string(),
  personId: IdentityNodeIdSchema,
  identifierId: IdentityNodeIdSchema,
  confidence: z.number().min(0).max(1),
  source: MatchSourceSchema,
});
export type IdentityEdge = z.infer<typeof IdentityEdgeSchema>;

export const IdentityGraphSchema = z.object({
  nodes: z.array(IdentityNodeSchema),
  edges: z.array(IdentityEdgeSchema),
});
export type IdentityGraph = z.infer<typeof IdentityGraphSchema>;

/** A change to a graph: what to add and what to remove. Removals carry the full objects so a patch can be inverted. */
export const GraphPatchSchema = z.object({
  addNodes: z.array(IdentityNodeSchema),
  removeNodes: z.array(IdentityNodeSchema),
  addEdges: z.array(IdentityEdgeSchema),
  removeEdges: z.array(IdentityEdgeSchema),
});
export type GraphPatch = z.infer<typeof GraphPatchSchema>;

// --- API contract ---------------------------------------------------------------------

/** Most hops the neighbourhood endpoint will walk. */
export const MAX_NEIGHBOURHOOD_DEPTH = 6;
/** Most nodes one neighbourhood response holds (the DOM renderer is built for about 200). */
export const MAX_NEIGHBOURHOOD_NODES = 200;

/** `GET /api/identity/:customerId?depth=N` */
export const NeighbourhoodResponseSchema = z.object({
  rootId: IdentityNodeIdSchema,
  depth: z.number().int().min(0),
  /** True when the node limit stopped the walk early. */
  truncated: z.boolean(),
  graph: IdentityGraphSchema,
});
export type NeighbourhoodResponse = z.infer<typeof NeighbourhoodResponseSchema>;

/** `GET /api/identity/node/:id/neighbors`: the node, its direct neighbours and the edges between them. */
export const NeighborsResponseSchema = z.object({
  nodeId: IdentityNodeIdSchema,
  graph: IdentityGraphSchema,
});
export type NeighborsResponse = z.infer<typeof NeighborsResponseSchema>;

/** `POST /api/identity/merge`: move every identifier of `mergeId` onto `keepId`, then remove `mergeId`. */
export const MergeRequestSchema = z.object({
  keepId: IdentityNodeIdSchema,
  mergeId: IdentityNodeIdSchema,
});
export type MergeRequest = z.input<typeof MergeRequestSchema>;

export const MergeResponseSchema = z.object({
  patch: GraphPatchSchema,
  /** Identifiers that moved from the merged person to the kept person. */
  moved: z.array(IdentityNodeIdSchema),
  /** Identifiers both people already had; the merged person's copy of the link was dropped. */
  shared: z.array(IdentityNodeIdSchema),
});
export type MergeResponse = z.infer<typeof MergeResponseSchema>;

/**
 * `POST /api/identity/split`: move some identifiers of `personId` to a new (or restored) person.
 * `keepShared` identifiers are linked to BOTH people (used to undo a merge exactly).
 */
export const SplitRequestSchema = z.object({
  personId: IdentityNodeIdSchema,
  move: z.array(IdentityNodeIdSchema),
  keepShared: z.array(IdentityNodeIdSchema).optional(),
  /** Re-create this person (undo of a merge). Omit to let the server create a new profile. */
  target: PersonNodeSchema.optional(),
});
export type SplitRequest = z.input<typeof SplitRequestSchema>;

export const SplitResponseSchema = z.object({
  patch: GraphPatchSchema,
  target: PersonNodeSchema,
});
export type SplitResponse = z.infer<typeof SplitResponseSchema>;

/** Smallest and largest sizes the sample endpoint accepts. */
export const SAMPLE_SIZE_LIMITS = { min: 50, max: 10_000, default: 5_000 } as const;

/**
 * `GET /api/identity/sample?size=5000`: a big graph in a compact shape.
 * WHY plain strings and index links: 5,000 nodes and their links are sent and parsed at once.
 * Links as `[sourceIndex, targetIndex, confidence]` are about three times smaller than edge
 * objects, and the canvas renderer needs indexes anyway (typed arrays are indexed).
 */
export const GraphSampleSchema = z.object({
  nodes: z.array(z.object({ id: z.string(), type: IdentityNodeTypeSchema, label: z.string() })),
  links: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0), z.number().min(0).max(1)])),
});
export type GraphSample = z.infer<typeof GraphSampleSchema>;

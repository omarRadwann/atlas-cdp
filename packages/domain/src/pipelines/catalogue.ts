/**
 * WHAT   The catalogue of every pipeline node kind: 4 sources, 6 transforms, 5 destinations.
 * WHY    One list that the canvas, the palette, the validator, the config form, the mock server
 *        and the run simulation all read. Nothing else in the app hard-codes a kind.
 * TOPIC  Registry pattern; open/closed principle; deriving types from data
 *        (indexed access types, `Extract`, `z.output`).
 * HOW    Each kind is declared with `defineNodeKind`. The tuple `NODE_KIND_SPECS` is `as const`,
 *        so `NodeKind` (the union of ids) and `NodeConfig<'filter'>` (the typed settings of one
 *        kind) are computed from the data. Add a kind to the list and the types follow.
 *        `NodeCatalogue` is a tiny interface so the validator can be given another catalogue
 *        in tests (dependency inversion).
 * TRADE-OFF  The list is one file, so adding a kind touches this file (plus an icon and texts in
 *        the portal). We accept that: no canvas, node, form or validator code changes, which is
 *        the part of open/closed that matters. A plugin system with dynamic registration would
 *        remove even this edit, but would lose the compile-time `NodeKind` union.
 * SAY IT "The node types are data in a registry, and the TypeScript types are derived from that data."
 * SEE    packages/domain/src/pipelines/node-kind.ts, apps/portal/src/features/pipelines/registry/presentation.ts
 */
import { z } from 'zod';
import { defineNodeKind, rows, type NodeKindSpec } from './node-kind.ts';

// --- Sources: no inputs, one output --------------------------------------------------------

const webEvents = defineNodeKind({
  kind: 'web-events',
  category: 'source',
  inputs: [],
  outputs: [{ id: 'out', type: 'events' }],
  configSchema: z.object({
    siteName: z.string().min(1).max(60).default('Store website'),
    sampleRate: z.number().int().min(1).max(100).default(100),
  }),
  estimateRows: rows.source(24_000),
});

const mobileApp = defineNodeKind({
  kind: 'mobile-app',
  category: 'source',
  inputs: [],
  outputs: [{ id: 'out', type: 'events' }],
  configSchema: z.object({
    appName: z.string().min(1).max(60).default('Shopper app'),
    platform: z.enum(['ios', 'android', 'both']).default('both'),
  }),
  estimateRows: rows.source(18_000),
});

const crmFile = defineNodeKind({
  kind: 'crm-file',
  category: 'source',
  inputs: [],
  outputs: [{ id: 'out', type: 'records' }],
  configSchema: z.object({
    fileName: z.string().min(1).max(80).default('contacts.csv'),
    delimiter: z.enum(['comma', 'semicolon', 'tab']).default('comma'),
    hasHeader: z.boolean().default(true),
  }),
  estimateRows: rows.source(6_000),
});

const streamingTopic = defineNodeKind({
  kind: 'streaming-topic',
  category: 'source',
  inputs: [],
  outputs: [{ id: 'out', type: 'events' }],
  configSchema: z.object({
    topic: z.string().min(1).max(80).default('orders.v1'),
    startFrom: z.enum(['latest', 'earliest']).default('latest'),
  }),
  estimateRows: rows.source(30_000),
});

// --- Transforms: inputs and outputs --------------------------------------------------------

const ANY_DATA = ['events', 'records', 'profiles'] as const;

const filter = defineNodeKind({
  kind: 'filter',
  category: 'transform',
  inputs: [{ id: 'in', accepts: ANY_DATA, required: true, multiple: false }],
  // A "generic" port: a filter of events gives events, a filter of profiles gives profiles.
  outputs: [{ id: 'out', type: { inheritFrom: 'in' } }],
  configSchema: z.object({
    field: z.string().min(1).max(60).default('country'),
    operator: z.enum(['equals', 'not-equals', 'contains', 'greater-than']).default('equals'),
    value: z.string().max(80).default('AE'),
  }),
  estimateRows: rows.keep(0.35, 0.75),
});

const mapFields = defineNodeKind({
  kind: 'map-fields',
  category: 'transform',
  inputs: [{ id: 'in', accepts: ['events', 'records'], required: true, multiple: false }],
  outputs: [{ id: 'out', type: 'records' }],
  configSchema: z.object({
    mappings: z.array(z.string().min(1)).default(['email -> email_address', 'tel -> phone']),
    dropUnmapped: z.boolean().default(false),
  }),
  estimateRows: rows.all(),
});

const join = defineNodeKind({
  kind: 'join',
  category: 'transform',
  inputs: [
    { id: 'left', accepts: ANY_DATA, required: true, multiple: false },
    { id: 'right', accepts: ['records', 'profiles'], required: true, multiple: false },
  ],
  outputs: [{ id: 'out', type: 'records' }],
  configSchema: z.object({
    key: z.string().min(1).max(60).default('customer_id'),
    joinType: z.enum(['inner', 'left']).default('inner'),
  }),
  // A join keeps at most the smaller side, minus rows without a match.
  estimateRows: (rowsIn, random) => Math.round(Math.min(...rowsIn, Number.MAX_SAFE_INTEGER) * (0.6 + random() * 0.3)),
});

const deduplicate = defineNodeKind({
  kind: 'deduplicate',
  category: 'transform',
  inputs: [{ id: 'in', accepts: ANY_DATA, required: true, multiple: false }],
  outputs: [{ id: 'out', type: { inheritFrom: 'in' } }],
  configSchema: z.object({
    keyField: z.string().min(1).max(60).default('email'),
    keep: z.enum(['first', 'last']).default('last'),
  }),
  estimateRows: rows.keep(0.8, 0.95),
});

const identityResolution = defineNodeKind({
  kind: 'identity-resolution',
  category: 'transform',
  inputs: [{ id: 'in', accepts: ['events', 'records'], required: true, multiple: true }],
  outputs: [{ id: 'out', type: 'profiles' }],
  configSchema: z.object({
    matchOn: z.array(z.string().min(1)).min(1).default(['email', 'phone']),
    strategy: z.enum(['deterministic', 'probabilistic']).default('deterministic'),
    threshold: z.number().min(0.5).max(1).default(0.9),
  }),
  // Many events collapse into one profile per person.
  estimateRows: rows.keep(0.08, 0.15),
});

const aggregateWindow = defineNodeKind({
  kind: 'aggregate-window',
  category: 'transform',
  inputs: [{ id: 'in', accepts: ['events'], required: true, multiple: false }],
  outputs: [{ id: 'out', type: 'records' }],
  configSchema: z.object({
    windowMinutes: z.number().int().min(1).max(1440).default(60),
    groupBy: z.string().min(1).max(60).default('customer_id'),
    metric: z.enum(['count', 'sum', 'average']).default('count'),
  }),
  estimateRows: rows.keep(0.05, 0.12),
});

// --- Destinations: inputs only -------------------------------------------------------------

const segmentStore = defineNodeKind({
  kind: 'segment-store',
  category: 'destination',
  inputs: [{ id: 'in', accepts: ['profiles'], required: true, multiple: false }],
  outputs: [],
  configSchema: z.object({
    segmentName: z.string().min(1).max(60).default('High-value shoppers'),
  }),
  estimateRows: rows.all(),
});

const emailTool = defineNodeKind({
  kind: 'email-tool',
  category: 'destination',
  inputs: [{ id: 'in', accepts: ['profiles'], required: true, multiple: false }],
  outputs: [],
  configSchema: z.object({
    listName: z.string().min(1).max(60).default('Weekly newsletter'),
    doubleOptIn: z.boolean().default(true),
  }),
  estimateRows: rows.all(),
});

const adAudience = defineNodeKind({
  kind: 'ad-audience',
  category: 'destination',
  inputs: [{ id: 'in', accepts: ['profiles'], required: true, multiple: false }],
  outputs: [],
  configSchema: z.object({
    audienceName: z.string().min(1).max(60).default('Lookalike seed'),
    refreshHours: z.number().int().min(1).max(168).default(24),
  }),
  estimateRows: rows.all(),
});

const webhook = defineNodeKind({
  kind: 'webhook',
  category: 'destination',
  inputs: [{ id: 'in', accepts: ANY_DATA, required: true, multiple: true }],
  outputs: [],
  configSchema: z.object({
    // `.test` is a reserved top-level domain, so this URL can never reach a real server.
    url: z.url().default('https://hooks.atlas.test/pipeline'),
    batchSize: z.number().int().min(1).max(1000).default(100),
  }),
  estimateRows: rows.all(),
});

const warehouse = defineNodeKind({
  kind: 'warehouse',
  category: 'destination',
  inputs: [{ id: 'in', accepts: ANY_DATA, required: true, multiple: true }],
  outputs: [],
  configSchema: z.object({
    table: z.string().min(1).max(80).default('analytics.events'),
    mode: z.enum(['append', 'overwrite']).default('append'),
  }),
  estimateRows: rows.all(),
});

/** Every node kind, in palette order. `as const` keeps each literal kind id. */
export const NODE_KIND_SPECS = [
  webEvents,
  mobileApp,
  crmFile,
  streamingTopic,
  filter,
  mapFields,
  join,
  deduplicate,
  identityResolution,
  aggregateWindow,
  segmentStore,
  emailTool,
  adAudience,
  webhook,
  warehouse,
] as const;

/** One spec from the catalogue (a union of 15 exact types). */
export type AnyNodeKindSpec = (typeof NODE_KIND_SPECS)[number];
/** 'web-events' | 'mobile-app' | ... computed from the data above. */
export type NodeKind = AnyNodeKindSpec['kind'];
/**
 * The typed settings of one kind.
 * @example type F = NodeConfig<'filter'>; // { field: string; operator: 'equals' | ...; value: string }
 */
export type NodeConfig<K extends NodeKind> = z.output<Extract<AnyNodeKindSpec, { kind: K }>['configSchema']>;

/**
 * All kind ids, typed as a non-empty tuple so `z.enum` accepts it.
 * WHY a cast: `.map` returns `NodeKind[]`; z.enum needs "at least one item", which we know is true.
 */
export const NODE_KINDS = NODE_KIND_SPECS.map((spec) => spec.kind) as [NodeKind, ...NodeKind[]];

/** Parses an unknown string into a `NodeKind`. @example NodeKindSchema.parse('filter') */
export const NodeKindSchema = z.enum(NODE_KINDS);

/** What the validator and the simulation need: a way to find a kind's spec (dependency inversion). */
export interface NodeCatalogue {
  find(kind: string): NodeKindSpec | undefined;
  all(): readonly NodeKindSpec[];
}

/**
 * Builds a catalogue from a list of specs.
 * @example
 * const testCatalogue = createCatalogue([myFakeKind]);
 */
export function createCatalogue(specs: readonly NodeKindSpec[]): NodeCatalogue {
  const byKind = new Map(specs.map((spec) => [spec.kind, spec]));
  return { find: (kind) => byKind.get(kind), all: () => specs };
}

/** The app's catalogue. @example nodeCatalogue.find('filter')?.inputs */
export const nodeCatalogue: NodeCatalogue = createCatalogue(NODE_KIND_SPECS);

/**
 * Type guard: is this string one of our kinds?
 * @example if (isNodeKind(text)) addNode(text);
 */
export function isNodeKind(value: string): value is NodeKind {
  return (NODE_KINDS as readonly string[]).includes(value);
}

/**
 * The spec of a kind we know exists.
 * @example getNodeKindSpec('join').inputs.length; // 2
 */
export function getNodeKindSpec(kind: NodeKind): AnyNodeKindSpec {
  const spec = NODE_KIND_SPECS.find((candidate) => candidate.kind === kind);
  // Cannot happen: NodeKind is derived from this same list.
  if (!spec) throw new Error(`Unknown node kind "${kind}"`);
  return spec;
}

/**
 * The default settings of a kind (every schema field has a default).
 * @example defaultConfig('filter'); // { field: 'country', operator: 'equals', value: 'AE' }
 */
export function defaultConfig(kind: NodeKind): Record<string, unknown> {
  const config: unknown = getNodeKindSpec(kind).configSchema.parse({});
  return isRecord(config) ? config : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

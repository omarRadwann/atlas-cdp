/**
 * WHAT   The building blocks of a node kind: port types, port specs and `defineNodeKind`.
 * WHY    Every pipeline node (a source, a transform or a destination) must say what data it
 *        takes in, what it gives out, and which settings it has. The canvas, the validator,
 *        the config form and the run simulation all read this one description.
 * TOPIC  Factory / registry pattern; typed ports; zod schemas as the single source of truth;
 *        TypeScript `const` type parameters.
 * HOW    A kind is a plain object: `kind` id, `category`, `inputs`, `outputs`, a zod
 *        `configSchema` (every field has a default) and `estimateRows` for the fake run.
 *        An output port either has a fixed type, or "inherits" the type of one of its inputs,
 *        like a generic function `<T>(x: T) => T`: a filter of events gives events.
 *        `defineNodeKind` is an identity function. It only exists so TypeScript keeps the
 *        literal kind id ('filter', not string) and the exact schema type.
 * TRADE-OFF  Data-driven kinds are less flexible than a class per kind with custom code, but
 *        the whole app stays generic: no component has a `switch (kind)`.
 * SAY IT "Each node kind is data: ports plus a zod schema, so the UI, the validator and the form are all generic."
 * SEE    packages/domain/src/pipelines/catalogue.ts, apps/portal/src/features/pipelines/components/nodes/PipelineNode.tsx,
 *        learn/react-flow/custom-nodes-and-handles
 */
import type { z } from 'zod';

/** The kinds of data that move along an edge. */
export const PORT_TYPES = ['events', 'records', 'profiles'] as const;
export type PortType = (typeof PORT_TYPES)[number];

export const NODE_CATEGORIES = ['source', 'transform', 'destination'] as const;
export type NodeCategory = (typeof NODE_CATEGORIES)[number];

/** An input handle on a node. */
export interface InputPortSpec {
  /** Unique inside the node, e.g. 'in', 'left', 'right'. Becomes the React Flow handle id. */
  readonly id: string;
  /** Data types this port can receive. */
  readonly accepts: readonly PortType[];
  /** The pipeline is invalid while a required input is not connected. */
  readonly required: boolean;
  /** May more than one edge end here? (A warehouse can take several streams; a filter cannot.) */
  readonly multiple: boolean;
}

/** The output type of a port: fixed, or the same type as an input (a "generic" port). */
export type OutputPortType = PortType | { readonly inheritFrom: string };

/** An output handle on a node. */
export interface OutputPortSpec {
  readonly id: string;
  readonly type: OutputPortType;
}

/**
 * Estimates how many rows a node sends out, given the rows on each input.
 * `random` returns a number in [0, 1) from a seeded generator, so runs are repeatable.
 */
export type RowEstimator = (rowsIn: readonly number[], random: () => number) => number;

/** Everything the app knows about one node kind. */
export interface NodeKindSpec<K extends string = string, S extends z.ZodObject = z.ZodObject> {
  readonly kind: K;
  readonly category: NodeCategory;
  readonly inputs: readonly InputPortSpec[];
  readonly outputs: readonly OutputPortSpec[];
  /** Settings of the node. Every field has a default, so `configSchema.parse({})` gives a valid config. */
  readonly configSchema: S;
  readonly estimateRows: RowEstimator;
}

/**
 * Declares a node kind and keeps its literal types.
 * WHY `const K`: without it, TypeScript widens `kind: 'filter'` to `string`, and we could not
 * build the `NodeKind` union from the catalogue.
 * @example
 * export const filter = defineNodeKind({ kind: 'filter', category: 'transform', inputs: [...], ... });
 */
export function defineNodeKind<const K extends string, S extends z.ZodObject>(
  spec: NodeKindSpec<K, S>,
): NodeKindSpec<K, S> {
  return spec;
}

/**
 * True when an output of type `from` may go into an input that accepts `accepts`.
 * @example
 * isPortCompatible('events', ['events', 'records']); // true
 */
export function isPortCompatible(from: PortType, accepts: readonly PortType[]): boolean {
  return accepts.includes(from);
}

/** Small helpers so each kind's row estimate reads like a sentence. */
export const rows = {
  /** A source: a base size with +/- 20 % noise. @example rows.source(12_000) */
  source:
    (base: number): RowEstimator =>
    (_rowsIn, random) =>
      Math.round(base * (0.8 + random() * 0.4)),
  /** Keeps a share of the input, between `min` and `max`. @example rows.keep(0.4, 0.8) */
  keep:
    (min: number, max: number): RowEstimator =>
    (rowsIn, random) =>
      Math.round(sum(rowsIn) * (min + random() * (max - min))),
  /** Passes everything through (destinations). @example rows.all() */
  all: (): RowEstimator => (rowsIn) => sum(rowsIn),
};

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

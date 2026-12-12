/**
 * WHAT   Branded id types: CustomerId, SegmentId, PipelineId and IdentityNodeId.
 * WHY    All ids are strings. Without brands, passing a SegmentId where a CustomerId is
 *        expected compiles fine and fails at run time.
 * TOPIC  Advanced TypeScript: branded (nominal) types.
 * HOW    A brand is an intersection with a property that only exists in the type system.
 *        `string & { [brand]: 'CustomerId' }` is still a string at run time, but two
 *        different brands are not assignable to each other.
 *        Ids are created only through small "make" functions that check the prefix.
 * TRADE-OFF  We need a constructor function (or a cast) to create ids. A class wrapper would
 *        be safer at run time but costs an allocation per id and breaks JSON.
 * SAY IT "A branded type gives nominal typing to a structural type system at zero run-time cost."
 * SEE    learn/typescript/branded-types
 */
import { z } from 'zod';

declare const brand: unique symbol;

/**
 * Adds a compile-time-only tag to a base type.
 * @example
 * type Email = Brand<string, 'Email'>;
 */
export type Brand<T, Tag extends string> = T & { readonly [brand]: Tag };

export type CustomerId = Brand<string, 'CustomerId'>;
export type SegmentId = Brand<string, 'SegmentId'>;
export type PipelineId = Brand<string, 'PipelineId'>;
export type IdentityNodeId = Brand<string, 'IdentityNodeId'>;

/** The prefix each id kind must start with. Easy to read in logs and URLs. */
export const ID_PREFIX = {
  customer: 'cus_',
  segment: 'seg_',
  pipeline: 'pip_',
  identityNode: 'idn_',
} as const;

function checkPrefix(value: string, prefix: string, label: string): string {
  if (!value.startsWith(prefix) || value.length <= prefix.length) {
    throw new TypeError(`Invalid ${label}: "${value}" must start with "${prefix}"`);
  }
  return value;
}

/**
 * Id makers: check the prefix, then brand the string.
 * WHY casts: these makers are the only trusted places where a checked string becomes a brand.
 * @example makeCustomerId('cus_42')
 */
export const makeCustomerId = (value: string) => checkPrefix(value, ID_PREFIX.customer, 'CustomerId') as CustomerId;
/** @example makeSegmentId('seg_1') */
export const makeSegmentId = (value: string) => checkPrefix(value, ID_PREFIX.segment, 'SegmentId') as SegmentId;
/** @example makePipelineId('pip_1') */
export const makePipelineId = (value: string) => checkPrefix(value, ID_PREFIX.pipeline, 'PipelineId') as PipelineId;
/** @example makeIdentityNodeId('idn_1') */
export const makeIdentityNodeId = (value: string) =>
  checkPrefix(value, ID_PREFIX.identityNode, 'IdentityNodeId') as IdentityNodeId;

/**
 * Zod schemas that parse a plain string into the branded id.
 * WHY: data from the network is `unknown`; the schema is where it earns its brand.
 * @example
 * CustomerIdSchema.parse('cus_7'); // CustomerId
 */
export const CustomerIdSchema = z
  .string()
  .startsWith(ID_PREFIX.customer)
  .min(ID_PREFIX.customer.length + 1)
  .transform(makeCustomerId);
export const SegmentIdSchema = z
  .string()
  .startsWith(ID_PREFIX.segment)
  .min(ID_PREFIX.segment.length + 1)
  .transform(makeSegmentId);
export const PipelineIdSchema = z
  .string()
  .startsWith(ID_PREFIX.pipeline)
  .min(ID_PREFIX.pipeline.length + 1)
  .transform(makePipelineId);
export const IdentityNodeIdSchema = z
  .string()
  .startsWith(ID_PREFIX.identityNode)
  .min(ID_PREFIX.identityNode.length + 1)
  .transform(makeIdentityNodeId);

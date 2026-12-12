/**
 * WHAT   Public surface of `@atlas/domain/segments`: the rule-tree types, zod schemas, tree
 *        edits, the three interpreters (evaluate, text, SQL) and validation.
 * TOPIC  Module design: one small, stable import path for the feature and the co-pilot.
 * HOW    The builder (portal), the mock server and the Stage 3 co-pilot all import from here.
 *        The co-pilot produces a `SegmentGroup`, checks it with `parseSegment`, and shows
 *        `segmentToText` to the user.
 */
export type * from './types.ts';
export * from './fields.ts';
export * from './tree.ts';
export * from './visitor.ts';
export * from './evaluate.ts';
export * from './text.ts';
export * from './query.ts';
export * from './schema.ts';
export * from './validate.ts';

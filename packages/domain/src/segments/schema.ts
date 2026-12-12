/**
 * WHAT   zod schemas for the segment AST and for the segment API (list, detail, save, estimate, fields).
 * WHY    Rule trees arrive as `unknown`: from the network, from localStorage, and later from
 *        the co-pilot's parser. They must be checked at run time before any code trusts them.
 * TOPIC  zod 4: recursive schemas with `z.lazy`, unions, tuples, `readonly`; schema/type agreement.
 * HOW    One small schema per (field type, operator family). The group schema refers to the
 *        node schema lazily, because the tree is recursive.
 *        The node schemas are annotated with the hand-written types (`z.ZodType<SegmentNode>`),
 *        so if the schema and the type ever disagree, this file stops compiling.
 *        API schemas (`SegmentSchema`, ...) are inferred from zod, because they are plain records.
 * TRADE-OFF  `z.union` tries each option in turn and gives longer error lists than a
 *        discriminated union, but it supports our two-level discriminant (fieldType + operator).
 * SAY IT "The annotation `z.ZodType<SegmentNode>` makes the compiler prove the schema matches the type."
 * SEE    packages/domain/src/segments/types.ts, packages/domain/src/segments/validate.ts
 */
import { z } from 'zod';
import { CustomerIdSchema, SegmentIdSchema } from '../core/brand.ts';
import { CustomerTierSchema } from '../entities/customer.ts';
import { FIELD_TYPES } from './fields.ts';
import type { SegmentCondition, SegmentGroup, SegmentNode } from './types.ts';

const NodeIdSchema = z.string().min(1);
const LocalizedSchema = z.object({ en: z.string(), ar: z.string() });
const DaySchema = z.iso.date();

/** A condition object for one field type and a set of operators that share a value schema. */
function conditionSchema<const T extends string, const O extends readonly [string, ...string[]], V extends z.ZodType>(
  fieldType: T,
  operators: O,
  value: V,
) {
  return z.object({
    kind: z.literal('condition'),
    id: NodeIdSchema,
    fieldType: z.literal(fieldType),
    field: z.string().min(1),
    operator: z.enum(operators),
    value,
  });
}

const NumberRangeSchema = z.tuple([z.number(), z.number()]).readonly();
const DayRangeSchema = z.tuple([DaySchema, DaySchema]).readonly();
const DaysSchema = z.number().int().min(1).max(3650);

/** Every condition variant. Annotated, so it must produce exactly `SegmentCondition`. */
export const SegmentConditionSchema: z.ZodType<SegmentCondition> = z.union([
  conditionSchema('string', ['equals', 'notEquals', 'contains', 'startsWith'], z.string()),
  conditionSchema('string', ['isSet', 'isNotSet'], z.null()),
  conditionSchema('number', ['eq', 'neq', 'gt', 'gte', 'lt', 'lte'], z.number()),
  conditionSchema('number', ['between'], NumberRangeSchema),
  conditionSchema('date', ['before', 'after'], DaySchema),
  conditionSchema('date', ['between'], DayRangeSchema),
  conditionSchema('date', ['inLastDays', 'notInLastDays'], DaysSchema),
  conditionSchema('enum', ['in', 'notIn'], z.array(z.string()).readonly()),
  conditionSchema('boolean', ['isTrue', 'isFalse'], z.null()),
  conditionSchema('event', ['atLeast', 'atMost', 'exactly'], z.number().int().min(0)).extend({
    withinDays: DaysSchema,
  }),
]);

/**
 * A group. `children` is lazy because a group contains nodes, which contain groups.
 * PITFALL: without `z.lazy`, the schema would read `SegmentNodeSchema` before it exists.
 */
export const SegmentGroupSchema: z.ZodType<SegmentGroup> = z.object({
  kind: z.literal('group'),
  id: NodeIdSchema,
  op: z.enum(['and', 'or']),
  not: z.boolean(),
  children: z.array(z.lazy(() => SegmentNodeSchema)).readonly(),
});

/**
 * Any node of the tree.
 * @example SegmentNodeSchema.safeParse(JSON.parse(text)).success
 */
export const SegmentNodeSchema: z.ZodType<SegmentNode> = z.union([SegmentGroupSchema, SegmentConditionSchema]);

// ---------------------------------------------------------------------------------------------
// API shapes
// ---------------------------------------------------------------------------------------------

export const SEGMENT_STATUSES = ['draft', 'active', 'archived'] as const;
export const SegmentStatusSchema = z.enum(SEGMENT_STATUSES);
export type SegmentStatus = z.infer<typeof SegmentStatusSchema>;

/** How often the audience is recomputed. A discriminated union on `kind`. */
export const SegmentScheduleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('manual') }),
  z.object({ kind: z.literal('daily'), hourUtc: z.number().int().min(0).max(23) }),
  z.object({
    kind: z.literal('weekly'),
    weekday: z.number().int().min(0).max(6),
    hourUtc: z.number().int().min(0).max(23),
  }),
]);
export type SegmentSchedule = z.infer<typeof SegmentScheduleSchema>;

const NameSchema = z.string().trim().min(2).max(80);
const DescriptionSchema = z.string().trim().max(280);

/** What the user writes: everything except server-owned fields. */
export const SegmentDraftSchema = z.object({
  name: NameSchema,
  description: DescriptionSchema,
  status: SegmentStatusSchema,
  schedule: SegmentScheduleSchema,
  root: SegmentGroupSchema,
});
export type SegmentDraft = z.infer<typeof SegmentDraftSchema>;

/** PUT body: the draft plus the version the client started from (optimistic concurrency). */
export const SegmentUpdateSchema = SegmentDraftSchema.extend({ version: z.number().int().min(1) });
export type SegmentUpdate = z.infer<typeof SegmentUpdateSchema>;

/** A saved segment. */
export const SegmentSchema = SegmentDraftSchema.extend({
  id: SegmentIdSchema,
  version: z.number().int().min(1),
  owner: z.string(),
  /** Last estimated audience size, or null if never estimated. */
  size: z.number().int().min(0).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Segment = z.infer<typeof SegmentSchema>;

/** A row of the list page: no rule tree, but a ready-made English and Arabic summary. */
export const SegmentSummarySchema = SegmentSchema.omit({ root: true }).extend({
  conditionCount: z.number().int().min(0),
  summary: LocalizedSchema,
});
export type SegmentSummary = z.infer<typeof SegmentSummarySchema>;

export const SegmentListSchema = z.object({ items: z.array(SegmentSummarySchema) });
export type SegmentList = z.infer<typeof SegmentListSchema>;

/** POST /api/segments/estimate body. */
export const EstimateRequestSchema = z.object({
  root: SegmentGroupSchema,
  /** How many matching customers to return as a preview (the review step asks for more). */
  sampleLimit: z.number().int().min(0).max(1000).default(20),
});
export type EstimateRequest = z.input<typeof EstimateRequestSchema>;

/** A matching customer in the preview. No email or phone: the preview never needs PII. */
export const SampleCustomerSchema = z.object({
  id: CustomerIdSchema,
  firstName: z.string(),
  lastName: z.string(),
  city: z.string(),
  tier: CustomerTierSchema,
  lifetimeValue: z.number(),
});
export type SampleCustomer = z.infer<typeof SampleCustomerSchema>;

/** POST /api/segments/estimate response. The count is scaled up from a scanned sample. */
export const EstimateSchema = z.object({
  count: z.number().int().min(0),
  total: z.number().int().min(0),
  scanned: z.number().int().min(0),
  matchedInScan: z.number().int().min(0),
  sample: z.array(SampleCustomerSchema),
});
export type Estimate = z.infer<typeof EstimateSchema>;

/** One field of `GET /api/segment-fields`. */
export const SegmentFieldSchema = z.object({
  key: z.string(),
  type: z.enum(FIELD_TYPES),
  category: z.enum(['profile', 'consent', 'events']),
  label: LocalizedSchema,
  options: z.array(z.object({ value: z.string(), label: LocalizedSchema })).optional(),
  multi: z.boolean().optional(),
});
export const SegmentFieldListSchema = z.object({ fields: z.array(SegmentFieldSchema) });
export type SegmentFieldList = z.infer<typeof SegmentFieldListSchema>;

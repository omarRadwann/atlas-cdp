/**
 * WHAT   `describeFields`: turns a node kind's zod schema into a list of form fields.
 * WHY    15 node kinds have different settings. Writing 15 forms by hand would repeat code and
 *        drift from the schemas. Instead the config panel is generated from the schema.
 * TOPIC  Dynamic forms; schema introspection with `z.toJSONSchema`; "parse, don't trust"
 *        even for data we produce ourselves.
 * HOW    zod 4 can describe any schema as JSON Schema (`z.toJSONSchema`). We read that
 *        description (it is `unknown`-ish data) with a small zod schema of the field shapes we
 *        support: text, url, number, integer, boolean, a choice (enum) and a list of strings.
 *        Each becomes a `FieldDescriptor` (a discriminated union on `type`), and the form
 *        renders one input per descriptor. A field we cannot describe is skipped, not guessed.
 * TRADE-OFF  JSON Schema loses zod-only details (custom refinements). Validation still uses the
 *        real zod schema, so the form is generated from the description but checked by the source.
 * SAY IT "The form is generated from the schema's JSON description, and validated by the schema itself."
 * SEE    apps/portal/src/features/pipelines/components/SchemaForm.tsx, packages/domain/src/pipelines/catalogue.ts
 */
import { z } from 'zod';

export type FieldDescriptor =
  | { readonly type: 'text' | 'url'; readonly name: string; readonly maxLength: number | null }
  | {
      readonly type: 'number' | 'integer';
      readonly name: string;
      readonly min: number | null;
      readonly max: number | null;
    }
  | { readonly type: 'boolean'; readonly name: string }
  | { readonly type: 'choice'; readonly name: string; readonly options: readonly string[] }
  | { readonly type: 'string-list'; readonly name: string };

/** The JSON Schema shapes we know how to render. Anything else fails to parse and is skipped. */
const JsonFieldSchema = z.union([
  z.object({ type: z.literal('string'), enum: z.array(z.string()).min(1) }),
  z.object({ type: z.literal('string'), format: z.literal('uri') }),
  z.object({ type: z.literal('string'), maxLength: z.number().optional() }),
  z.object({ type: z.enum(['number', 'integer']), minimum: z.number().optional(), maximum: z.number().optional() }),
  z.object({ type: z.literal('boolean') }),
  z.object({ type: z.literal('array'), items: z.object({ type: z.literal('string') }) }),
]);

const JsonObjectSchema = z.object({ properties: z.record(z.string(), z.unknown()) });

const cache = new WeakMap<z.ZodObject, readonly FieldDescriptor[]>();

/**
 * Lists the editable fields of an object schema, in declaration order.
 * WHY a WeakMap cache: the schemas are module constants, so we describe each one only once,
 * and the cache entry goes away if a schema is ever garbage-collected.
 * @example
 * describeFields(z.object({ n: z.number().min(1) })); // [{ type: 'number', name: 'n', min: 1, max: null }]
 */
export function describeFields(schema: z.ZodObject): readonly FieldDescriptor[] {
  const cached = cache.get(schema);
  if (cached) return cached;
  // io: 'input' describes what the user types (fields with defaults are optional on input).
  const json = JsonObjectSchema.safeParse(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }));
  const fields: FieldDescriptor[] = [];
  for (const [name, raw] of Object.entries(json.success ? json.data.properties : {})) {
    const parsed = JsonFieldSchema.safeParse(raw);
    if (!parsed.success) continue;
    const field = parsed.data;
    switch (field.type) {
      case 'string':
        if ('enum' in field) fields.push({ type: 'choice', name, options: field.enum });
        else if ('format' in field) fields.push({ type: 'url', name, maxLength: null });
        else fields.push({ type: 'text', name, maxLength: field.maxLength ?? null });
        break;
      case 'number':
      case 'integer':
        fields.push({ type: field.type, name, min: field.minimum ?? null, max: field.maximum ?? null });
        break;
      case 'boolean':
        fields.push({ type: 'boolean', name });
        break;
      case 'array':
        fields.push({ type: 'string-list', name });
        break;
    }
  }
  cache.set(schema, fields);
  return fields;
}

/**
 * Splits "a, b ,c" into ['a', 'b', 'c'] (empty parts are dropped).
 * @example parseList('email, phone'); // ['email', 'phone']
 */
export function parseList(text: string): string[] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

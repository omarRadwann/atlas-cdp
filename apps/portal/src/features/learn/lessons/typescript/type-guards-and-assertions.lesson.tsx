/**
 * WHAT   Lesson: narrowing (`typeof`, `in`, `instanceof`, `Array.isArray`, equality), user-defined
 *        type guards (`x is T`), assertion functions (`asserts x is T`), and schema validation.
 * WHY    Data from the network, storage and users arrives as `unknown`. Guards are how it becomes
 *        typed safely; a wrong guard is a lie the compiler believes.
 * TOPIC  Advanced TypeScript: control-flow narrowing, type predicates, assertion signatures,
 *        inferred type predicates (TS 5.5+), zod `safeParse` as a guard generator.
 * HOW    The reader pastes JSON. The demo runs a hand-written guard and shows every check with
 *        pass/fail and the narrowed type after it, then runs the same data through a zod schema.
 * TRADE-OFF  Hand-written guards are fast and dependency-free but can drift from the type;
 *        a schema (zod) is the single source of both the type and the check.
 * SAY IT "A type guard is a function whose boolean return tells the compiler the type; the compiler trusts it, so it must be correct."
 * SEE    packages/domain/src/core/api-error.ts (isApiError), apps/portal/src/features/learn/lib/progress.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, Label, Textarea } from '@atlas/ui';
import { useId, useState } from 'react';
import { z } from 'zod';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

interface Customer {
  id: string;
  name: string;
  tags: string[];
  lastSeen?: string;
}

/** A user-defined type guard. Every check narrows `value` a bit more. */
function isCustomer(value: unknown): value is Customer {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'tags' in value &&
    Array.isArray(value.tags) &&
    value.tags.every((tag) => typeof tag === 'string') &&
    (!('lastSeen' in value) || typeof value.lastSeen === 'string')
  );
}

/** An assertion function: returns nothing, throws if wrong, and narrows the caller's variable. */
function assertCustomer(value: unknown): asserts value is Customer {
  if (!isCustomer(value)) throw new TypeError('Not a customer');
}

const CustomerSchema = z.object({
  id: z.string(),
  name: z.string(),
  tags: z.array(z.string()),
  lastSeen: z.string().optional(),
});

// --- Type tests ---------------------------------------------------------------------------------
const mixed = [1, null, 2, undefined];
export const numbers = mixed.filter((x) => x != null); // TS 5.5+ infers the predicate `x is number`
const input: unknown = JSON.parse('{"id":"cus_1","name":"Lina","tags":[]}');
assertCustomer(input);
export const afterAssert = input; // narrowed by the assertion above
type Parsed = z.infer<typeof CustomerSchema>;
export type TypeChecks = [
  Expect<Equal<typeof numbers, number[]>>,
  Expect<Equal<typeof afterAssert, Customer>>,
  Expect<Equal<Parsed, { id: string; name: string; tags: string[]; lastSeen?: string | undefined }>>,
];

// --- Demo -------------------------------------------------------------------------------------------
interface Check {
  readonly code: string;
  readonly narrowsTo: string;
  readonly pass: (value: unknown) => boolean;
}

/** The same checks as `isCustomer`, one by one, so the demo can show where narrowing stops. */
const CHECKS: readonly Check[] = [
  { code: "typeof value === 'object'", narrowsTo: 'object | null', pass: (v) => typeof v === 'object' },
  { code: 'value !== null', narrowsTo: 'object', pass: (v) => v !== null },
  {
    code: "'id' in value && typeof value.id === 'string'",
    // WHY "unknown": `in` adds Record<"id", unknown>; typeof narrows the reference value.id, not the object type.
    narrowsTo: 'object & Record<"id", unknown>, and value.id is string',
    pass: (v) => has(v, 'id', 'string'),
  },
  {
    code: "'name' in value && typeof value.name === 'string'",
    narrowsTo: '... & Record<"name", unknown>, and value.name is string',
    pass: (v) => has(v, 'name', 'string'),
  },
  {
    code: "'tags' in value && Array.isArray(value.tags)",
    narrowsTo: '... & Record<"tags", unknown>, and value.tags is any[]',
    pass: (v) => typeof v === 'object' && v !== null && 'tags' in v && Array.isArray(v.tags),
  },
  {
    code: "value.tags.every((t) => typeof t === 'string')",
    narrowsTo: '(no narrowing: every() returns boolean)',
    pass: (v) =>
      typeof v === 'object' &&
      v !== null &&
      'tags' in v &&
      Array.isArray(v.tags) &&
      v.tags.every((t) => typeof t === 'string'),
  },
  {
    code: "!('lastSeen' in value) || typeof value.lastSeen === 'string'",
    narrowsTo: 'Customer (by the predicate `value is Customer`)',
    pass: (v) => typeof v === 'object' && v !== null && (!('lastSeen' in v) || typeof v.lastSeen === 'string'),
  },
];

function has(value: unknown, key: string, type: 'string'): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    key in value &&
    typeof (value as Record<string, unknown>)[key] === type
  );
}

const PRESETS = {
  valid: '{ "id": "cus_1", "name": "Lina Haddad", "tags": ["vip"] }',
  'missing name': '{ "id": "cus_2", "tags": [] }',
  'bad tag': '{ "id": "cus_3", "name": "Omar", "tags": ["new", 42] }',
  null: 'null',
  array: '[{ "id": "cus_4" }]',
} as const;

function Demo() {
  const [text, setText] = useState<string>(PRESETS.valid);
  const textId = useId();

  let parsed: { ok: true; value: unknown } | { ok: false; message: string };
  try {
    parsed = { ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    // `error` is unknown in a catch clause (useUnknownInCatchVariables): narrow before use.
    parsed = { ok: false, message: error instanceof Error ? error.message : String(error) };
  }

  let firstFail = -1;
  if (parsed.ok) {
    const { value } = parsed;
    firstFail = CHECKS.findIndex((check) => !check.pass(value));
  }
  const zodResult = parsed.ok ? CustomerSchema.safeParse(parsed.value) : null;

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Edit the JSON or pick a preset. Each line of the guard narrows the type a bit more, until one check fails.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Presets">
        {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((name) => (
          <Button key={name} size="sm" variant="outline" onClick={() => setText(PRESETS[name])}>
            {name}
          </Button>
        ))}
      </div>
      <div className="grid gap-1">
        <Label htmlFor={textId}>JSON from the network (type: unknown)</Label>
        <Textarea
          id={textId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={4}
          dir="ltr"
          className="font-mono text-sm"
        />
      </div>
      <div aria-live="polite" className="grid gap-3">
        {!parsed.ok ? (
          <Badge tone="danger">JSON.parse threw: {parsed.message}</Badge>
        ) : (
          <>
            <ol className="grid gap-1 font-mono text-sm">
              {CHECKS.map((check, index) => {
                const reached = firstFail === -1 || index <= firstFail;
                const passed = firstFail === -1 || index < firstFail;
                return (
                  <li key={check.code} className={reached ? '' : 'opacity-40'}>
                    <Badge tone={!reached ? 'outline' : passed ? 'success' : 'danger'}>
                      {!reached ? 'skipped' : passed ? 'pass' : 'fail'}
                    </Badge>{' '}
                    {check.code}
                    {passed && reached ? (
                      <span className="text-muted-foreground">
                        {' '}
                        {'=>'} value: {check.narrowsTo}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
            <p className="text-sm">
              isCustomer(value):{' '}
              <Badge tone={firstFail === -1 ? 'success' : 'danger'}>
                {firstFail === -1 ? 'true: value is Customer' : 'false: value is still unknown'}
              </Badge>
            </p>
            <p className="text-sm">
              CustomerSchema.safeParse(value):{' '}
              {zodResult?.success ? (
                <Badge tone="success">success</Badge>
              ) : (
                <Badge tone="danger">
                  {zodResult?.error.issues
                    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
                    .join('; ')}
                </Badge>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        <strong>Narrowing</strong> is how TypeScript makes a wide type smaller inside a branch. It follows your control
        flow: after <code>if (typeof x === &apos;string&apos;)</code>, x is a string in that block. The built-in
        narrowing operators are <code>typeof</code>, <code>instanceof</code>, <code>in</code>,{' '}
        <code>Array.isArray</code>, equality (<code>=== null</code>, a tag check) and truthiness.
      </p>
      <CodeBlock
        title="Built-in narrowing"
        code={`function show(value: string | number | Date | { label: string } | null) {
  if (value === null) return '-';                       // equality removes null
  if (typeof value === 'string') return value;          // string
  if (typeof value === 'number') return value.toFixed(2); // number
  if (value instanceof Date) return value.toISOString(); // Date (class check)
  return value.label;                                    // only { label } is left
}

if ('kind' in error) { ... }   // 'in' narrows unions by a property name`}
      />
      <h3>User-defined type guards: value is T</h3>
      <p>
        For your own types, write a function that returns <code>value is T</code>. When it returns true, the
        caller&apos;s variable becomes T. The compiler <strong>does not check</strong> that the body is correct: if the
        guard returns true for a wrong object, every line after it trusts a lie.
      </p>
      <CodeBlock
        title="Guard and assertion"
        highlight={[1, 6]}
        code={`function isCustomer(value: unknown): value is Customer {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'string' && ...;
}

function assertCustomer(value: unknown): asserts value is Customer {
  if (!isCustomer(value)) throw new TypeError('Not a customer');
}

const data: unknown = await response.json();
assertCustomer(data);
data.name; // Customer from here on: the assertion narrowed it`}
      />
      <ul>
        <li>
          A <strong>type guard</strong> returns a boolean; use it in <code>if</code> and <code>.filter()</code>.
        </li>
        <li>
          An <strong>assertion function</strong> returns nothing and throws on failure; everything after the call is
          narrowed. It must be declared with an explicit type (a <code>function</code> or a typed <code>const</code>),
          or the compiler ignores it.
        </li>
        <li>
          Since TypeScript 5.5 simple arrow functions get an <strong>inferred</strong> predicate:{' '}
          <code>[1, null].filter((x) =&gt; x != null)</code> is <code>number[]</code>.
        </li>
      </ul>
      <Callout tone="tip">
        For network data, prefer a schema. <code>CustomerSchema.safeParse(data)</code> checks every field, reports{' '}
        <em>which</em> field is wrong, and <code>z.infer</code> gives the type, so the guard and the type can never
        drift apart. Atlas parses every API response with zod in the HttpClient.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/type-guards-and-assertions',
  track: 'typescript',
  order: 6,
  title: 'Type guards and assertion functions',
  summary:
    'Narrow unknown data with typeof, in and instanceof, write value is T guards and asserts functions, and know when a schema is better.',
  sayIt:
    'A type guard returns value is T and an assertion function asserts value is T; the compiler trusts both blindly, so for network data I let a zod schema be the guard and the type.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/core/api-error.ts',
      note: "isApiError(value: unknown): value is ApiError, using typeof, 'in' and a Set lookup.",
    },
    {
      path: 'apps/portal/src/features/learn/lib/progress.ts',
      note: 'parse(): unknown from localStorage narrowed with Array.isArray and a filter predicate.',
    },
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'Every response body is parsed with a zod schema at the boundary.',
    },
  ],
  questions: [
    {
      q: 'What is a user-defined type guard, and what is the risk?',
      a: 'It is a function with a return type like `value is Customer`. When it returns true, TypeScript narrows the argument to that type in the calling code; when false, it narrows to the rest. The risk is that the compiler does not verify the body. If the function returns true for data that is not really a Customer, the code after it trusts wrong types and fails at runtime. So guards must be small and tested, or generated from a schema.',
      pocket: '`x is T` narrows the caller, but the compiler trusts it without checking.',
    },
    {
      q: 'How is an assertion function different from a type guard?',
      a: 'A type guard returns a boolean and narrows inside an if-branch. An assertion function has the return type `asserts value is T` (or just `asserts condition`) and returns nothing; if it returns normally, the value is narrowed for the rest of the scope, and if the check fails it throws. It is good for preconditions, such as checking a config at start-up. It must be called through a name with an explicit type annotation, otherwise TypeScript ignores the assertion.',
      pocket: 'Guards narrow inside if; assertions throw or narrow everything after the call.',
    },
    {
      q: 'Which operators narrow types in TypeScript?',
      a: '`typeof` for primitives and functions, `instanceof` for classes, `in` for checking a property name, `Array.isArray`, equality checks against literals or null, and truthiness checks. Checking a discriminant field narrows a union. Since 5.5, simple predicates in callbacks like `.filter(x => x !== undefined)` are inferred. Narrowing follows control flow, including early returns and `throw`.',
      pocket: 'typeof, instanceof, in, Array.isArray, equality, truthiness and tag checks.',
    },
    {
      q: 'How do you validate API responses in a typed app?',
      a: 'Treat the body as `unknown` and parse it at the boundary with a runtime schema, for example zod. The schema checks every field and gives a clear error path, and `z.infer` derives the TypeScript type from it, so there is one source of truth. After parsing, the rest of the app works with trusted types. In Atlas the HttpClient takes a schema for each call and throws a typed validation error if the data does not match.',
      pocket: 'unknown in, schema at the boundary, typed data out.',
    },
  ],
});

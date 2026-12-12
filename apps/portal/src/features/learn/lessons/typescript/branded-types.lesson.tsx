/**
 * WHAT   Lesson: branded (nominal) types: `CustomerId` and `SegmentId` are both strings, but not interchangeable.
 * WHY    TypeScript is structural: two types with the same shape are the same type. Passing a
 *        segment id where a customer id is expected compiles, and fails only in production.
 * TOPIC  Advanced TypeScript: structural vs nominal typing, intersection with a phantom field,
 *        `unique symbol`, smart constructors, zod `.transform` into a brand.
 * HOW    The demo calls the real `makeCustomerId` / `makeSegmentId` / `CustomerIdSchema` from
 *        @atlas/domain on what the reader types, and shows which functions would accept the
 *        result. Compile-time claims are proven with `@ts-expect-error` lines in this file.
 * TRADE-OFF  Brands exist only at compile time; the runtime value is a plain string. The only
 *        honest way to create one is a constructor that checks the value (or a schema).
 * SAY IT "A brand adds a phantom field to a primitive type so the compiler treats same-shaped ids as different types; a smart constructor is the only door in."
 * SEE    packages/domain/src/core/brand.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import {
  CustomerIdSchema,
  makeCustomerId,
  makeSegmentId,
  type Brand,
  type CustomerId,
  type SegmentId,
} from '@atlas/domain';
import { Badge, Input, Label, Select } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

/** Functions that take a specific brand. */
function openCustomer(id: CustomerId): string {
  return `/customers/${id}`;
}
function openSegment(id: SegmentId): string {
  return `/segments/${id}`;
}

// --- Compile-time proof ----------------------------------------------------------------------------
/** Never called: the compiler checks the @ts-expect-error lines. */
export function brandProof(customer: CustomerId, segment: SegmentId, raw: string) {
  openCustomer(customer);
  // @ts-expect-error -- a SegmentId is not a CustomerId, even though both are strings.
  openCustomer(segment);
  // @ts-expect-error -- a plain string has no brand; it must go through makeCustomerId first.
  openCustomer(raw);
  const asText: string = customer; // a brand is still a string: it can be used where a string is expected
  return asText;
}

type Euros = Brand<number, 'Euros'>;
type Dirhams = Brand<number, 'Dirhams'>;
export type TypeChecks = [
  Expect<Equal<CustomerId extends string ? true : false, true>>,
  Expect<Equal<string extends CustomerId ? true : false, false>>,
  Expect<Equal<SegmentId extends CustomerId ? true : false, false>>,
  Expect<Equal<Euros extends Dirhams ? true : false, false>>,
  Expect<Equal<ReturnType<typeof makeCustomerId>, CustomerId>>,
];

// --- Demo --------------------------------------------------------------------------------------------
type Maker = 'makeCustomerId' | 'makeSegmentId' | 'CustomerIdSchema.safeParse';

type Outcome =
  | { readonly ok: true; readonly brand: 'CustomerId' | 'SegmentId'; readonly value: string }
  | { readonly ok: false; readonly message: string };

function make(maker: Maker, raw: string): Outcome {
  try {
    switch (maker) {
      case 'makeCustomerId':
        return { ok: true, brand: 'CustomerId', value: makeCustomerId(raw) };
      case 'makeSegmentId':
        return { ok: true, brand: 'SegmentId', value: makeSegmentId(raw) };
      case 'CustomerIdSchema.safeParse': {
        const result = CustomerIdSchema.safeParse(raw);
        return result.success
          ? { ok: true, brand: 'CustomerId', value: result.data }
          : { ok: false, message: result.error.issues.map((issue) => issue.message).join('; ') };
      }
    }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

function Demo() {
  const [raw, setRaw] = useState('cus_1042');
  const [maker, setMaker] = useState<Maker>('makeCustomerId');
  const inputId = useId();
  const makerId = useId();
  const outcome = make(maker, raw);

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Type an id and pick a constructor. Try <code>seg_7</code> with makeCustomerId, or <code>cus_</code> alone. Then
        see which functions accept the branded value.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={inputId}>raw: string</Label>
          <Input
            id={inputId}
            value={raw}
            onChange={(event) => setRaw(event.target.value)}
            dir="ltr"
            className="font-mono"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={makerId}>Smart constructor</Label>
          <Select<Maker>
            id={makerId}
            value={maker}
            onValueChange={setMaker}
            options={[
              { value: 'makeCustomerId', label: 'makeCustomerId(raw)' },
              { value: 'makeSegmentId', label: 'makeSegmentId(raw)' },
              { value: 'CustomerIdSchema.safeParse', label: 'CustomerIdSchema.safeParse(raw)' },
            ]}
          />
        </div>
      </div>
      <div className="grid gap-2 text-sm" aria-live="polite">
        {outcome.ok ? (
          <>
            <p>
              Result: <Badge tone="success">{outcome.brand}</Badge> <code dir="ltr">&quot;{outcome.value}&quot;</code>{' '}
              (at runtime still a plain string: <code>typeof</code> is &quot;{typeof outcome.value}&quot;)
            </p>
            <ul className="grid gap-1 font-mono text-xs">
              <li>
                openCustomer(id):{' '}
                {outcome.brand === 'CustomerId' ? (
                  <Badge tone="success">compiles: {openCustomer(makeCustomerId(outcome.value))}</Badge>
                ) : (
                  <Badge tone="danger">compile error: SegmentId is not assignable to CustomerId</Badge>
                )}
              </li>
              <li>
                openSegment(id):{' '}
                {outcome.brand === 'SegmentId' ? (
                  <Badge tone="success">compiles: {openSegment(makeSegmentId(outcome.value))}</Badge>
                ) : (
                  <Badge tone="danger">compile error: CustomerId is not assignable to SegmentId</Badge>
                )}
              </li>
              <li>
                `Hello ${'{'}id{'}'}` (any string use): <Badge tone="success">compiles</Badge>
              </li>
            </ul>
          </>
        ) : (
          <p>
            Rejected at the door: <Badge tone="danger">{outcome.message}</Badge>
          </p>
        )}
      </div>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        TypeScript is <strong>structural</strong>: a type is defined by its shape, not by its name.{' '}
        <code>type CustomerId = string</code> is only an alias, so any string, including a segment id, fits. A{' '}
        <strong>brand</strong> makes the type nominal by adding a field that exists only in the type system.
      </p>
      <CodeBlock
        title="packages/domain/src/core/brand.ts"
        highlight={[1, 2]}
        code={`declare const brand: unique symbol;            // a key nobody else can write
export type Brand<T, Tag extends string> = T & { readonly [brand]: Tag };

export type CustomerId = Brand<string, 'CustomerId'>;
export type SegmentId  = Brand<string, 'SegmentId'>;

// The smart constructor: the only place a cast is allowed, right after the check.
export const makeCustomerId = (value: string) =>
  checkPrefix(value, 'cus_', 'CustomerId') as CustomerId;

// At the API boundary, zod checks and brands in one step:
export const CustomerIdSchema = z.string().startsWith('cus_').transform(makeCustomerId);`}
      />
      <h3>Why it works</h3>
      <ul>
        <li>
          <code>CustomerId</code> is <code>string &amp; {'{ [brand]: "CustomerId" }'}</code>. It is still a string, so
          you can print it or use it in a URL.
        </li>
        <li>
          A plain string lacks the <code>[brand]</code> field, so it is not assignable to CustomerId. A SegmentId has
          the field, but with a different literal, so it is not assignable either.
        </li>
        <li>
          <code>declare const brand: unique symbol</code> creates no runtime value. Using a symbol key (not{' '}
          <code>__brand</code>) means no real object can accidentally have it and it does not show up in autocomplete.
        </li>
      </ul>
      <Callout tone="pitfall">
        A brand is a promise, not a check. <code>&apos;oops&apos; as CustomerId</code> compiles. Keep the cast inside
        one constructor that validates, and use schemas at boundaries, so every branded value has really been checked.
      </Callout>
      <Callout tone="info">
        Brands are useful beyond ids: <code>Brand&lt;number, &apos;Cents&apos;&gt;</code> vs{' '}
        <code>Brand&lt;number, &apos;Dirhams&apos;&gt;</code> stops unit mix-ups, and{' '}
        <code>Brand&lt;string, &apos;SafeHtml&apos;&gt;</code> marks strings that were sanitized.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/branded-types',
  track: 'typescript',
  order: 9,
  title: 'Branded types',
  summary:
    'Make same-shaped primitives (customer ids and segment ids) incompatible at compile time, with a smart constructor as the only way in.',
  sayIt:
    'TypeScript is structural, so I brand ids with a phantom unique-symbol field; a SegmentId cannot be passed as a CustomerId, and a validating constructor or schema is the only way to create one.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/core/brand.ts',
      note: 'Brand<T, Tag>, the four id brands, smart constructors and zod schemas that brand on parse.',
    },
    {
      path: 'packages/domain/src/core/core.test.ts',
      note: 'Unit tests for the constructors: wrong prefixes are rejected at runtime.',
    },
  ],
  questions: [
    {
      q: 'What is a branded type and why would you use one?',
      a: 'TypeScript compares types by structure, so two aliases of `string` are the same type and can be mixed up. A branded type intersects the base type with a phantom property, for example `string & { readonly [brand]: "CustomerId" }`. Values of the base type no longer fit, and two brands with different tags do not fit each other. It catches bugs like passing a segment id to a customer function, or mixing currencies. There is no runtime cost because the brand exists only in types.',
      pocket: 'A phantom field makes same-shaped types incompatible, at zero runtime cost.',
    },
    {
      q: 'How do you create a branded value safely?',
      a: 'Through a smart constructor: a function that checks the raw value and only then casts it to the brand, for example `makeCustomerId` checks the `cus_` prefix and throws otherwise. At system boundaries a schema does the same, such as `z.string().startsWith("cus_").transform(makeCustomerId)`, so parsed API data comes out already branded. The rest of the code never casts. If people write `as CustomerId` everywhere, the brand stops meaning anything.',
      pocket: 'One validating constructor or schema; no casts anywhere else.',
    },
    {
      q: 'What is the difference between structural and nominal typing?',
      a: 'In nominal typing, as in Java or C#, two types are compatible only if they have the same declared name or an explicit relationship. In structural typing, as in TypeScript, they are compatible if their shapes match. Structural typing makes plain objects and duck typing easy, but it cannot tell apart types that have the same shape, like ids or units. Branding adds a nominal-like tag where you need it. Classes with a private field are also nominal in TypeScript.',
      pocket: 'Nominal compares names, structural compares shapes; brands add names where shapes match.',
    },
  ],
});

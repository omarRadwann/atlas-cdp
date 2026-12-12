/**
 * WHAT   Lesson: generics, constraints (`extends`), `keyof` and indexed access types (`T[K]`).
 * WHY    Generics are how typed helpers (`pluck`, `useQuery`, `http.get(schema)`) stay reusable
 *        without losing type information. Interviewers ask about them in almost every TS round.
 * TOPIC  Advanced TypeScript: type parameters, inference from arguments, `K extends keyof T`.
 * HOW    The demo runs a real generic `pluck(items, key)` on invented data. The reader picks the
 *        data set and the key; the panel shows what TypeScript infers for T, K and the return type.
 *        Type tests at the bottom prove the inferred types with the real compiler.
 * TRADE-OFF  The "inferred types" panel is a hand-written table that mirrors the compiler; the
 *        type tests keep it honest.
 * SAY IT "A generic is a type parameter the caller fills in, usually by inference; a constraint limits what can be passed."
 * SEE    apps/portal/src/shared/api/http-client.ts, learn/typescript/generic-components
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Label, Select } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

// --- The real generic functions the demo calls -------------------------------------------

/**
 * Returns the value of `key` from every item.
 * @example pluck([{ city: 'Dubai' }], 'city') // ['Dubai'], typed string[]
 */
function pluck<T, K extends keyof T>(items: readonly T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}

/** Without a constraint, `item.length` would not compile; `extends { length: number }` allows it. */
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}

// --- Invented data -----------------------------------------------------------------------
interface Customer {
  name: string;
  city: string;
  orders: number;
  vip: boolean;
}
interface Segment {
  title: string;
  size: number;
  live: boolean;
}

const CUSTOMERS: readonly Customer[] = [
  { name: 'Lina Haddad', city: 'Dubai', orders: 12, vip: true },
  { name: 'Omar Saleh', city: 'Riyadh', orders: 3, vip: false },
  { name: 'Maya Nasser', city: 'Doha', orders: 7, vip: false },
];
const SEGMENTS: readonly Segment[] = [
  { title: 'Weekend buyers', size: 4210, live: true },
  { title: 'Lapsed VIPs', size: 312, live: false },
];

const KEY_TYPES = {
  customers: { name: 'string', city: 'string', orders: 'number', vip: 'boolean' },
  segments: { title: 'string', size: 'number', live: 'boolean' },
} as const;
type DataSet = keyof typeof KEY_TYPES;

// --- Type tests: the real compiler checks every claim of this lesson ----------------------
export const cityList = pluck(CUSTOMERS, 'city');
export const sizeList = pluck(SEGMENTS, 'size');
export const longer = longest('abc', 'de');
export const longerArray = longest([1, 2], [3]);
export type TypeChecks = [
  Expect<Equal<typeof cityList, string[]>>,
  Expect<Equal<typeof sizeList, number[]>>,
  // T is inferred from BOTH arguments; here the two literal candidates become a union.
  Expect<Equal<typeof longer, 'abc' | 'de'>>,
  Expect<Equal<typeof longerArray, number[]>>,
  Expect<Equal<keyof Customer, 'name' | 'city' | 'orders' | 'vip'>>,
  Expect<Equal<Customer['orders' | 'vip'], number | boolean>>,
];
// @ts-expect-error -- 'email' is not in keyof Customer, so the constraint K extends keyof T rejects it.
pluck(CUSTOMERS, 'email');
// @ts-expect-error -- a number has no `length`, so it does not satisfy T extends { length: number }.
longest(1, 2);

function Demo() {
  const [dataSet, setDataSet] = useState<DataSet>('customers');
  const [key, setKey] = useState<string>('city');
  const dataId = useId();
  const keyId = useId();
  const keys = Object.keys(KEY_TYPES[dataSet]);
  const safeKey = keys.includes(key) ? key : (keys[0] ?? '');
  const typeName = (KEY_TYPES[dataSet] as Record<string, string>)[safeKey] ?? 'unknown';

  // The runtime call is the same generic function for both data sets.
  const result: unknown[] =
    dataSet === 'customers' ? pluck(CUSTOMERS, safeKey as keyof Customer) : pluck(SEGMENTS, safeKey as keyof Segment);

  const tName = dataSet === 'customers' ? 'Customer' : 'Segment';

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Pick a data set and a key. Watch how T, K and the return type follow your choice.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={dataId}>items (fills T)</Label>
          <Select<DataSet>
            id={dataId}
            value={dataSet}
            onValueChange={(next) => {
              setDataSet(next);
              setKey(Object.keys(KEY_TYPES[next])[0] ?? '');
            }}
            options={[
              { value: 'customers', label: 'CUSTOMERS: Customer[]' },
              { value: 'segments', label: 'SEGMENTS: Segment[]' },
            ]}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={keyId}>key (fills K)</Label>
          <Select<string>
            id={keyId}
            value={safeKey}
            onValueChange={setKey}
            options={keys.map((k) => ({ value: k, label: `'${k}'` }))}
          />
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-sm" aria-live="polite">
        <dt className="text-muted-foreground">T</dt>
        <dd>{tName}</dd>
        <dt className="text-muted-foreground">K</dt>
        <dd>
          &apos;{safeKey}&apos;{' '}
          <span className="text-muted-foreground">(must be one of: {keys.map((k) => `'${k}'`).join(' | ')})</span>
        </dd>
        <dt className="text-muted-foreground">T[K]</dt>
        <dd>
          {tName}[&apos;{safeKey}&apos;] = <Badge tone="primary">{typeName}</Badge>
        </dd>
        <dt className="text-muted-foreground">returns</dt>
        <dd>{typeName}[]</dd>
        <dt className="text-muted-foreground">value</dt>
        <dd>{JSON.stringify(result)}</dd>
      </dl>
      <Callout tone="tip">
        Try to imagine calling <code>pluck(CUSTOMERS, &apos;email&apos;)</code>. The constraint{' '}
        <code>K extends keyof T</code> rejects it at compile time. This file contains that exact call under{' '}
        <code>@ts-expect-error</code>, so the build proves the error happens.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A <strong>generic</strong> is a function or type with a <strong>type parameter</strong>, written in angle
        brackets. The caller fills the parameter in. Usually the caller does not write it: TypeScript{' '}
        <strong>infers</strong> it from the arguments. The point is to keep the link between input and output types.{' '}
        <code>identity(x: unknown): unknown</code>
        loses the type; <code>identity&lt;T&gt;(x: T): T</code> keeps it.
      </p>
      <CodeBlock
        title="pluck.ts"
        highlight={[1]}
        code={`function pluck<T, K extends keyof T>(items: readonly T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}

const cities = pluck(customers, 'city'); // string[]
const sizes = pluck(segments, 'size');   // number[]
pluck(customers, 'email');               // error: '"email"' is not assignable to 'keyof Customer'`}
      />
      <h3>How the compiler reads the call</h3>
      <ol>
        <li>
          From <code>customers: Customer[]</code> it infers <code>T = Customer</code>.
        </li>
        <li>
          From <code>&apos;city&apos;</code> it infers <code>K = &apos;city&apos;</code> (a literal type, because K has
          a constraint made of literal keys).
        </li>
        <li>
          It checks the <strong>constraint</strong>: is <code>&apos;city&apos;</code> assignable to{' '}
          <code>keyof Customer</code> (
          <code>&apos;name&apos; | &apos;city&apos; | &apos;orders&apos; | &apos;vip&apos;</code>)? Yes.
        </li>
        <li>
          It computes the return type with an <strong>indexed access type</strong>:{' '}
          <code>Customer[&apos;city&apos;]</code> is <code>string</code>, so the result is <code>string[]</code>.
        </li>
      </ol>
      <h3>Constraints</h3>
      <p>
        <code>T extends X</code> in a type parameter list means &ldquo;T can be any type that is assignable to X&rdquo;.
        It does two things: it rejects bad arguments, and inside the function it lets you use what X promises (for
        example <code>.length</code> when <code>T extends {'{ length: number }'}</code>).
      </p>
      <CodeBlock
        title="Constraint and default"
        code={`function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;   // OK: every T has length
}

// A default type parameter, used when nothing is passed or inferred:
interface Page<T = unknown> { items: T[]; total: number }`}
      />
      <Callout tone="pitfall">
        A type parameter that appears only once is usually a mistake. <code>function log&lt;T&gt;(x: T): void</code>{' '}
        gains nothing over <code>(x: unknown)</code>. Generics are useful when they <em>connect</em> two places:
        argument to return, or one argument to another.
      </Callout>
      <Callout tone="info">
        In Atlas, <code>http.get(path, schema)</code> is generic over the zod schema <code>S</code> and returns{' '}
        <code>Promise&lt;z.output&lt;S&gt;&gt;</code>. Pass a different schema and the result type follows, with no
        cast.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/generics-and-constraints',
  track: 'typescript',
  order: 1,
  title: 'Generics and constraints',
  summary:
    'Type parameters keep the link between input and output types; constraints like K extends keyof T limit what callers may pass.',
  sayIt:
    'A generic is a type parameter the caller fills in, usually by inference; a constraint like K extends keyof T limits it, and T[K] reads the matching property type.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'request<S extends z.ZodType>(...) returns Promise<z.output<S>>: the schema decides the result type.',
    },
    {
      path: 'packages/domain/src/core/result.ts',
      note: 'Result<T, E> and mapResult<T, U, E>: generics that connect input and output.',
    },
    {
      path: 'apps/portal/src/app/store/hooks.ts',
      note: 'useSelector.withTypes<RootState>(): a generic hook bound once to the app state type.',
    },
  ],
  questions: [
    {
      q: 'What problem do generics solve? Why not use `any` or `unknown`?',
      a: 'Generics let one function or type work with many types while keeping the relation between them. With `any` you lose all checking; with `unknown` you keep safety but the caller gets `unknown` back and must cast. A generic like `identity<T>(x: T): T` returns exactly the type that came in. The type parameter is filled in by inference at each call, so callers rarely write it. This is how libraries such as TanStack Query and zod give typed results without casts.',
      pocket: 'Generics keep the link between input and output types without giving up checking.',
    },
    {
      q: 'Explain `K extends keyof T` and `T[K]`.',
      a: '`keyof T` is the union of the property names of T, for example `"name" | "city"`. `K extends keyof T` constrains K to be one (or a union) of those names, so passing a key that does not exist is a compile error. `T[K]` is an indexed access type: the type of property K in T. Together they type a function like `getProp(obj, key)` so that the result has the exact type of that property. If K is a union, `T[K]` is the union of the matching property types.',
      pocket: 'keyof T lists the keys, K extends keyof T restricts the key, T[K] gives its value type.',
    },
    {
      q: 'How does TypeScript infer a type parameter, and when must you write it yourself?',
      a: 'TypeScript looks at the arguments and finds candidate types for each parameter, then picks the best common type and checks it against the constraint. A literal such as `"a"` is kept when T is returned directly, when T is constrained to a primitive, or when T is a `const` type parameter; when T only appears inside the return type, as in `T[]`, it is widened to `string`. You must write the type argument when nothing in the arguments mentions it, for example `useState<User | null>(null)` or `new Map<string, number>()`. You may also write it to get a clearer error at the call site.',
      pocket: 'Inference comes from arguments; write it explicitly when no argument carries the type.',
    },
    {
      q: 'What is a type parameter default and when is it useful?',
      a: 'A default, written `<T = unknown>`, is used when the caller does not pass the parameter and it cannot be inferred. It is common in library types, for example `Page<T = unknown>` or an event emitter with a default event map. It keeps simple usage short while allowing precise types when needed. Defaults must come after required parameters, like default function arguments.',
      pocket: '`<T = X>` gives a fallback type when nothing is passed or inferred.',
    },
  ],
});

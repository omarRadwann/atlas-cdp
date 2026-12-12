/**
 * WHAT   Lesson: mapped types, modifiers (`readonly`, `?`, `-readonly`, `-?`) and key remapping with `as`.
 * WHY    Partial, Required, Readonly, Pick, Record and every "form state of T" type are mapped types.
 *        Senior interviews ask you to write one, often with key remapping.
 * TOPIC  Advanced TypeScript: `{ [K in keyof T]: ... }`, homomorphic mapped types, modifiers,
 *        `as` clauses, filtering keys with `never`, `Capitalize`.
 * HOW    The demo is a mapped-type builder. The reader picks modifiers, a key remap and a value
 *        transform for a `Customer` interface and sees the resulting type, property by property.
 *        Type tests at the bottom check each building block with the real compiler.
 * TRADE-OFF  The builder prints types from a small runtime model; the type tests keep it honest.
 * SAY IT "A mapped type loops over keys; modifiers add or remove readonly and ?, and an as clause renames or filters keys."
 * SEE    apps/portal/src/features/learn/types.ts, learn/typescript/template-literal-types
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Label, Select } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

// --- The real types --------------------------------------------------------------------------
interface Customer {
  readonly id: string;
  name: string;
  email?: string;
  orders: number;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type Complete<T> = { [K in keyof T]-?: T[K] };
type Getters<T> = { [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K] };
type StringKeysOnly<T> = { [K in keyof T as T[K] extends string | undefined ? K : never]: T[K] };
type Flags<T> = { [K in keyof T]?: boolean };

export type TypeChecks = [
  Expect<Equal<Mutable<Customer>, { id: string; name: string; email?: string; orders: number }>>,
  Expect<Equal<Complete<Customer>, { readonly id: string; name: string; email: string; orders: number }>>,
  Expect<
    Equal<
      Getters<Customer>,
      {
        readonly getId: () => string;
        getName: () => string;
        getEmail?: () => string | undefined;
        getOrders: () => number;
      }
    >
  >,
  Expect<Equal<StringKeysOnly<Customer>, { readonly id: string; name: string; email?: string }>>,
  // Homomorphic: readonly is copied from Customer even though we only wrote ?.
  Expect<Equal<Flags<Customer>, { readonly id?: boolean; name?: boolean; email?: boolean; orders?: boolean }>>,
  // -? removes the ? from getEmail, but the function still returns string | undefined (demo model relies on this).
  Expect<
    Equal<{ [K in keyof Customer as `get${Capitalize<K>}`]-?: () => Customer[K] }['getEmail'], () => string | undefined>
  >,
  // The built-ins are mapped types too:
  Expect<Equal<Pick<Customer, 'name' | 'orders'>, { name: string; orders: number }>>,
  Expect<Equal<Record<'a' | 'b', number>, { a: number; b: number }>>,
];

// --- Runtime model for the builder -------------------------------------------------------------
interface Prop {
  readonly key: string;
  readonly type: string;
  readonly readonly: boolean;
  readonly optional: boolean;
}
const BASE: readonly Prop[] = [
  { key: 'id', type: 'string', readonly: true, optional: false },
  { key: 'name', type: 'string', readonly: false, optional: false },
  { key: 'email', type: 'string', readonly: false, optional: true },
  { key: 'orders', type: 'number', readonly: false, optional: false },
];

type Modifier = 'keep' | 'add' | 'remove';
type Remap = 'none' | 'getters' | 'stringOnly';
type ValueMap = 'same' | 'boolean' | 'nullable';

const MODIFIER_TEXT: Record<Modifier, { readonly: string; optional: string }> = {
  keep: { readonly: '', optional: '' },
  add: { readonly: 'readonly ', optional: '?' },
  remove: { readonly: '-readonly ', optional: '-?' },
};

function apply(mod: Modifier, current: boolean): boolean {
  return mod === 'keep' ? current : mod === 'add';
}

function build(ro: Modifier, opt: Modifier, remap: Remap, value: ValueMap): { definition: string; result: Prop[] } {
  const asClause =
    remap === 'getters'
      ? ' as `get${Capitalize<string & K>}`'
      : remap === 'stringOnly'
        ? ' as T[K] extends string | undefined ? K : never'
        : '';
  const valueText = value === 'same' ? 'T[K]' : value === 'boolean' ? 'boolean' : 'T[K] | null';
  const definition = `type Mapped<T> = {\n  ${MODIFIER_TEXT[ro].readonly}[K in keyof T${asClause}]${MODIFIER_TEXT[opt].optional}: ${
    remap === 'getters' ? `() => ${valueText}` : valueText
  };\n};`;

  const result = BASE.flatMap((prop): Prop[] => {
    if (remap === 'stringOnly' && prop.type !== 'string') return []; // `never` as a key drops it
    const optional = apply(opt, prop.optional);
    // `-?` also removes `undefined` that came from `?`; getters see `string | undefined` when the key was optional.
    let type = value === 'same' ? prop.type : value === 'boolean' ? 'boolean' : `${prop.type} | null`;
    if (remap === 'getters') {
      // T[K] of an optional property includes undefined; -? only strips it from the property itself, not inside the function.
      if (value !== 'boolean' && prop.optional) type = `${type} | undefined`;
      type = `() => ${type}`;
    }
    return [
      {
        key: remap === 'getters' ? `get${prop.key.charAt(0).toUpperCase()}${prop.key.slice(1)}` : prop.key,
        type,
        // An as clause over keyof T is still homomorphic: modifiers are copied, even for renamed keys.
        readonly: apply(ro, prop.readonly),
        optional,
      },
    ];
  });
  return { definition, result };
}

function Demo() {
  const [ro, setRo] = useState<Modifier>('keep');
  const [opt, setOpt] = useState<Modifier>('keep');
  const [remap, setRemap] = useState<Remap>('none');
  const [value, setValue] = useState<ValueMap>('same');
  const ids = { ro: useId(), opt: useId(), remap: useId(), value: useId() };
  const { definition, result } = build(ro, opt, remap, value);
  const modifierOptions = [
    { value: 'keep' as const, label: 'keep as in T' },
    { value: 'add' as const, label: 'add (+)' },
    { value: 'remove' as const, label: 'remove (-)' },
  ];

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Change the four settings. The mapped type and its result update for the Customer interface below.
      </p>
      <CodeBlock
        title="Input"
        code={`interface Customer {\n  readonly id: string;\n  name: string;\n  email?: string;\n  orders: number;\n}`}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={ids.ro}>readonly modifier</Label>
          <Select<Modifier> id={ids.ro} value={ro} onValueChange={setRo} options={modifierOptions} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={ids.opt}>? modifier</Label>
          <Select<Modifier> id={ids.opt} value={opt} onValueChange={setOpt} options={modifierOptions} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={ids.remap}>Key remap (as clause)</Label>
          <Select<Remap>
            id={ids.remap}
            value={remap}
            onValueChange={setRemap}
            options={[
              { value: 'none', label: 'none' },
              { value: 'getters', label: 'rename to getX' },
              { value: 'stringOnly', label: 'keep string keys only' },
            ]}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={ids.value}>Value type</Label>
          <Select<ValueMap>
            id={ids.value}
            value={value}
            onValueChange={setValue}
            options={[
              { value: 'same', label: 'T[K]' },
              { value: 'boolean', label: 'boolean' },
              { value: 'nullable', label: 'T[K] | null' },
            ]}
          />
        </div>
      </div>
      <CodeBlock title="Your mapped type" code={definition} />
      <div aria-live="polite">
        <CodeBlock
          title="Mapped<Customer>"
          code={`{\n${result.map((p) => `  ${p.readonly ? 'readonly ' : ''}${p.key}${p.optional ? '?' : ''}: ${p.type};`).join('\n')}\n}`}
        />
      </div>
      {remap === 'getters' ? (
        <Callout tone="tip">
          Notice <code>readonly getId</code> and <code>getEmail?</code>. Even with a renamed key, a mapping over{' '}
          <code>keyof T</code> is still homomorphic, so TypeScript copies each source property&apos;s modifiers. The
          type tests in this file prove it.
        </Callout>
      ) : null}
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A <strong>mapped type</strong> builds an object type by looping over a union of keys.{' '}
        <code>[K in Keys]: Value</code> means: for each K in Keys, add a property K with type Value. Value can use K,
        usually as <code>T[K]</code>.
      </p>
      <CodeBlock
        title="The building blocks"
        highlight={[1, 2, 3]}
        code={`type Readonly<T> = { readonly [K in keyof T]: T[K] };   // add readonly
type Partial<T>  = { [K in keyof T]?: T[K] };           // add ?
type Mutable<T>  = { -readonly [K in keyof T]: T[K] };  // remove readonly
type Required<T> = { [K in keyof T]-?: T[K] };          // remove ? (and the undefined it added)
type Record<K extends keyof any, V> = { [P in K]: V };  // keys from any union
type Pick<T, K extends keyof T> = { [P in K]: T[P] };`}
      />
      <h3>Homomorphic mapped types keep modifiers</h3>
      <p>
        When the keys are exactly <code>keyof T</code> (or <code>K extends keyof T</code>), the mapped type is called{' '}
        <strong>homomorphic</strong>. TypeScript then copies each property&apos;s <code>readonly</code> and{' '}
        <code>?</code> from T. That is why <code>Pick&lt;Customer, &apos;email&apos;&gt;</code> keeps{' '}
        <code>email?</code>. An <code>as</code> clause does not change this: the key still comes from{' '}
        <code>keyof T</code>, so a renamed key keeps the modifiers too. Over a plain union, as in <code>Record</code>,
        there is nothing to copy.
      </p>
      <h3>Key remapping with as</h3>
      <p>
        Since TypeScript 4.1 you can write <code>[K in keyof T as NewKey]</code>. NewKey can rename the key with a
        template literal type, or remove it by producing <code>never</code>:
      </p>
      <CodeBlock
        title="Rename and filter"
        code={`type Getters<T> = {
  [K in keyof T as \`get\${Capitalize<string & K>}\`]: () => T[K];
};
// Getters<Customer> = { readonly getId: () => string; getName: () => string;
//                      getEmail?: () => string | undefined; getOrders: () => number }
// Modifiers are copied from Customer: K still comes from keyof T.

type StringKeysOnly<T> = {
  [K in keyof T as T[K] extends string | undefined ? K : never]: T[K];
};
// never as a key removes the property: orders (number) disappears`}
      />
      <Callout tone="pitfall">
        <code>keyof T</code> can contain <code>number</code> and <code>symbol</code> keys. Template literals accept only
        string-like types, so write <code>Capitalize&lt;string &amp; K&gt;</code> (the intersection keeps only the
        string keys).
      </Callout>
      <Callout tone="info">
        Mapped types also work on arrays and tuples: a homomorphic mapped type over <code>[string, number]</code> gives
        a tuple back, not an object. That is how <code>Promise.all</code> types its result.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/mapped-types',
  track: 'typescript',
  order: 3,
  title: 'Mapped types and key remapping',
  summary:
    'Loop over keys to build types: add or remove readonly and ?, rename keys with as, and drop keys with never.',
  sayIt:
    'A mapped type loops over a union of keys; minus and plus modifiers change readonly and optional, and an as clause can rename keys or remove them by mapping to never.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/auth/permissions.ts',
      note: 'ROLE_PERMISSIONS satisfies Record<Role, readonly Permission[]>: the mapped type Record demands an entry for every Role.',
    },
    {
      path: 'apps/portal/src/features/learn/components/CodeBlock.tsx',
      note: 'Record<TokenKind, string>: a mapped type forces a class for every token kind.',
    },
    {
      path: 'apps/portal/src/features/learn/types.ts',
      note: 'Readonly fields on Lesson; the same as applying a readonly mapped type by hand.',
    },
  ],
  questions: [
    {
      q: 'Write `Partial`, `Required` and `Readonly` from scratch.',
      a: '`type MyPartial<T> = { [K in keyof T]?: T[K] }` adds the optional modifier to every key. `type MyRequired<T> = { [K in keyof T]-?: T[K] }` removes it; the minus sign removes a modifier, and it also removes the `undefined` that `?` added. `type MyReadonly<T> = { readonly [K in keyof T]: T[K] }` adds readonly. All three are homomorphic because they loop over `keyof T`, so other modifiers are kept. Note they are shallow: nested objects are not changed.',
      pocket: 'Loop over keyof T and add or remove ? and readonly with + and -.',
    },
    {
      q: 'What is key remapping and how do you filter keys?',
      a: 'Key remapping is the `as` clause: `[K in keyof T as NewKey]`. NewKey is any type expression that produces a string, number or symbol literal, often a template literal like `get${Capitalize<string & K>}`. If NewKey becomes `never`, that property is dropped, which is how you filter keys by their value type: `as T[K] extends string ? K : never`. Because K still comes from `keyof T`, a remapped type stays homomorphic and copies readonly and optional to the new key, which surprises many people.',
      pocket: '`as` renames keys; mapping a key to never removes it.',
    },
    {
      q: 'What does "homomorphic mapped type" mean and why does it matter?',
      a: 'A mapped type is homomorphic when it maps over `keyof T` for some type T, for example `{ [K in keyof T]: ... }` or `Pick`. TypeScript then knows each new property comes from a property of T and copies its readonly and optional modifiers. It also maps arrays and tuples to arrays and tuples instead of objects. A mapped type over an unrelated union, like `Record<"a" | "b", X>`, has no source properties, so there is nothing to copy.',
      pocket: 'Mapping over keyof T keeps readonly and ? from T, and keeps tuples as tuples.',
    },
  ],
});

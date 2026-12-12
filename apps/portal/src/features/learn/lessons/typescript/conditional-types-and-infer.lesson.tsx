/**
 * WHAT   Lesson: conditional types, `infer`, and distribution over unions, with a step-by-step evaluator.
 * WHY    `ReturnType`, `Awaited`, `Exclude`, `z.infer` and `Parameters` are all conditional types.
 *        Reading and writing them is a classic senior TypeScript interview task.
 * TOPIC  Advanced TypeScript: `T extends U ? X : Y`, `infer`, distributive conditional types,
 *        `[T] extends [U]` to stop distribution, `never` as the empty union.
 * HOW    The demo uses a small runtime model (lib/type-model.ts). The reader picks an input type,
 *        an operation and the distribution mode, then steps through the evaluation. Type tests at
 *        the bottom check every preset with the real compiler.
 * TRADE-OFF  The model knows only a few patterns; it shows the method, not the whole checker.
 * SAY IT "A conditional type is an if-statement on types; infer captures a piece of the matched type, and a naked T distributes over unions."
 * SEE    apps/portal/src/features/learn/lessons/typescript/lib/type-model.ts, apps/portal/src/shared/api/http-client.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Label, Select } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { StepList } from './lib/StepList.tsx';
import {
  arr,
  evaluate,
  fn,
  format,
  OPERATIONS,
  prim,
  promise,
  type OperationName,
  type TypeValue,
} from './lib/type-model.ts';
import type { Equal, Expect } from './lib/type-test.ts';

// --- The same types, checked by the real compiler -----------------------------------------
type ElementType<T> = T extends (infer U)[] ? U : T;
type ElementTypeW<T> = [T] extends [(infer U)[]] ? U : T;
type Unwrap<T> = T extends Promise<infer U> ? U : T;
type UnwrapW<T> = [T] extends [Promise<infer U>] ? U : T;
type ReturnOf<T> = T extends (...args: never[]) => infer R ? R : never;
type ReturnOfW<T> = [T] extends [(...args: never[]) => infer R] ? R : never;
type NonNull<T> = T extends null | undefined ? never : T;
type NonNullW<T> = [T] extends [null | undefined] ? never : T;
type IsString<T> = T extends string ? 'yes' : 'no';
type IsStringW<T> = [T] extends [string] ? 'yes' : 'no';

export type TypeChecks = [
  // string | number[]
  Expect<Equal<ElementType<string | number[]>, string | number>>,
  Expect<Equal<ElementTypeW<string | number[]>, string | number[]>>,
  // string[] | boolean[]: infer collects every match into a union
  Expect<Equal<ElementType<string[] | boolean[]>, string | boolean>>,
  Expect<Equal<ElementTypeW<string[] | boolean[]>, string | boolean>>,
  // Promise<number> | boolean
  Expect<Equal<Unwrap<Promise<number> | boolean>, number | boolean>>,
  Expect<Equal<UnwrapW<Promise<number> | boolean>, Promise<number> | boolean>>,
  // (() => Date) | string
  Expect<Equal<ReturnOf<(() => Date) | string>, Date>>,
  Expect<Equal<ReturnOfW<(() => Date) | string>, never>>,
  // string | null | undefined
  Expect<Equal<NonNull<string | null | undefined>, string>>,
  Expect<Equal<NonNullW<string | null | undefined>, string | null | undefined>>,
  // string | number
  Expect<Equal<IsString<string | number>, 'yes' | 'no'>>,
  Expect<Equal<IsStringW<string | number>, 'no'>>,
  // never: the empty union
  Expect<Equal<IsString<never>, never>>,
  Expect<Equal<IsStringW<never>, 'yes'>>,
  Expect<Equal<NonNullW<never>, never>>,
  // The built-ins are written the same way:
  Expect<Equal<ReturnType<() => Promise<string>>, Promise<string>>>,
  Expect<Equal<Awaited<Promise<Promise<string>>>, string>>,
  Expect<Equal<Parameters<(id: string, force: boolean) => void>, [id: string, force: boolean]>>,
];

// --- Demo presets (each one is covered by a type test above) -------------------------------
const INPUTS = {
  'string | number[]': [prim('string'), arr(prim('number'))],
  'string[] | boolean[]': [arr(prim('string')), arr(prim('boolean'))],
  'Promise<number> | boolean': [promise(prim('number')), prim('boolean')],
  '(() => Date) | string': [fn(prim('Date')), prim('string')],
  'string | null | undefined': [prim('string'), prim('null'), prim('undefined')],
  'string | number': [prim('string'), prim('number')],
  never: [],
} as const satisfies Record<string, TypeValue>;
type InputName = keyof typeof INPUTS;

/** Presets where the wrapped (non-distributive) form uses `infer` on never; the model avoids them. */
const SKIP_WRAPPED_NEVER: readonly OperationName[] = ['ElementType', 'Unwrap', 'ReturnOf'];

function Demo() {
  const [inputName, setInputName] = useState<InputName>('string | number[]');
  const [opName, setOpName] = useState<OperationName>('ElementType');
  const [distributive, setDistributive] = useState(true);
  const inputId = useId();
  const opId = useId();
  const op = OPERATIONS[opName];
  const input = INPUTS[inputName];
  const unsupported = !distributive && input.length === 0 && SKIP_WRAPPED_NEVER.includes(opName);
  const { steps, result } = evaluate(op, input, distributive);

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Pick an input type and a conditional type. Then press &ldquo;Next step&rdquo; to watch the compiler work. Turn
        off distribution to see the wrapped form <code>[T] extends [P]</code>.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor={inputId}>Input type T</Label>
          <Select<InputName>
            id={inputId}
            value={inputName}
            onValueChange={setInputName}
            options={(Object.keys(INPUTS) as InputName[]).map((name) => ({ value: name, label: name }))}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={opId}>Conditional type</Label>
          <Select<OperationName>
            id={opId}
            value={opName}
            onValueChange={setOpName}
            options={(Object.keys(OPERATIONS) as OperationName[]).map((name) => ({ value: name, label: name }))}
          />
        </div>
      </div>
      <LabeledSwitch
        label="Distribute over the union (naked T)"
        hint={distributive ? 'T extends P ? X : Y' : '[T] extends [P] ? X : Y'}
        checked={distributive}
        onCheckedChange={setDistributive}
      />
      <CodeBlock
        title="Definition"
        code={
          distributive
            ? op.definition
            : op.definition.replace(/T extends (.+?) \?/, (_m, p: string) => `[T] extends [${p}] ?`)
        }
      />
      {unsupported ? (
        <Callout tone="info">
          With <code>infer</code> and a wrapped <code>never</code>, nothing is bound for the inferred variable, so it
          falls back to its constraint (<code>unknown</code>). This model does not show that case; try another input.
        </Callout>
      ) : (
        <>
          {/* key: a new question restarts the walk-through at step 1. */}
          <StepList key={`${inputName}|${opName}|${String(distributive)}`} steps={steps} />
          <p className="text-sm" aria-live="polite">
            Result: <Badge tone="primary">{format(result)}</Badge>
          </p>
        </>
      )}
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A <strong>conditional type</strong> is an if-statement for types: <code>T extends U ? X : Y</code>. If T is
        assignable to U, the result is X, otherwise Y. On its own that is simple. Three rules make it powerful, and all
        three come up in interviews.
      </p>
      <h3>1. infer: capture part of the matched type</h3>
      <p>
        Inside the <code>extends</code> pattern you may write <code>infer U</code>. It declares a new type variable. If
        the match succeeds, U holds the part of T that sits in that position. U is only usable in the true branch.
      </p>
      <CodeBlock
        title="infer in different positions"
        highlight={[1, 2, 3]}
        code={`type ElementType<T> = T extends (infer U)[] ? U : T;                  // array element
type Unwrap<T>      = T extends Promise<infer U> ? U : T;              // promise value
type ReturnOf<T>    = T extends (...args: never[]) => infer R ? R : never; // return type
type FirstArg<T>    = T extends (first: infer A, ...rest: never[]) => unknown ? A : never;
type Head<T>        = T extends readonly [infer H, ...unknown[]] ? H : never; // tuple head
type Route<T>       = T extends \`/\${infer Section}/\${string}\` ? Section : never; // inside a string`}
      />
      <h3>2. Distribution: a naked T maps over a union</h3>
      <p>
        When the checked type is a <em>naked</em> type parameter (just <code>T</code>, not <code>T[]</code> or{' '}
        <code>[T]</code>) and you pass a union, TypeScript applies the conditional to <strong>each member</strong> and
        joins the results:
      </p>
      <CodeBlock
        code={`ElementType<string | number[]>
= ElementType<string> | ElementType<number[]>   // distribute
= string              | number                  // evaluate each member
= string | number`}
      />
      <p>
        This is how <code>Exclude&lt;T, U&gt; = T extends U ? never : T</code> removes members: each member that matches
        U becomes <code>never</code>, and <code>never</code> vanishes from a union.
      </p>
      <h3>3. Stop distribution with a tuple</h3>
      <p>
        Wrap both sides in a one-element tuple: <code>[T] extends [U]</code>. Now T is not naked, so the union is
        checked as one type. It matches only if <em>every</em> member fits.
      </p>
      <Callout tone="pitfall">
        <code>never</code> is the empty union. A distributive conditional over <code>never</code> returns{' '}
        <code>never</code> without checking anything. So <code>IsNever&lt;T&gt; = T extends never ? true : false</code>{' '}
        gives <code>never</code>, not <code>true</code>. The correct version is{' '}
        <code>[T] extends [never] ? true : false</code>.
      </Callout>
      <h3>Reading the built-ins</h3>
      <p>
        <code>ReturnType</code>, <code>Parameters</code>, <code>Awaited</code> (recursive), <code>Extract</code> and{' '}
        <code>Exclude</code> are all conditional types in <code>lib.es5.d.ts</code>. <code>NonNullable</code> used to be
        one too; since TypeScript 4.8 it is simply <code>T &amp; &#123;&#125;</code>. zod&apos;s{' '}
        <code>z.infer&lt;typeof schema&gt;</code> and <code>z.output&lt;S&gt;</code> are too. Atlas uses{' '}
        <code>z.output&lt;S&gt;</code> as the return type of every HTTP call.
      </p>
    </>
  );
}

export default defineLesson({
  id: 'typescript/conditional-types-and-infer',
  track: 'typescript',
  order: 2,
  title: 'Conditional types and infer',
  summary:
    'T extends U ? X : Y, infer to capture part of a type, distribution over unions, and the [T] wrapper that stops it.',
  sayIt:
    'A conditional type is an if-statement on types; infer captures part of the matched type, and a naked type parameter distributes over a union unless I wrap it in a tuple.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'Promise<z.output<S>>: zod computes the result type with conditional types.',
    },
    {
      path: 'packages/domain/src/auth/permissions.ts',
      note: 'z.infer<typeof RoleSchema> turns a runtime schema into a type.',
    },
    {
      path: 'apps/portal/src/features/learn/lessons/typescript/lib/type-test.ts',
      note: 'Equal<A, B> is itself a conditional type over two generic functions.',
    },
  ],
  questions: [
    {
      q: 'What does `infer` do? Write `ReturnType` yourself.',
      a: '`infer` declares a type variable inside the `extends` pattern of a conditional type. If the match succeeds, the variable holds the part of the type that sits in that position, and you can use it in the true branch. `type MyReturnType<T> = T extends (...args: never[]) => infer R ? R : never;` matches any function type and captures its return type as R. If T is not a function, the result is never. You can use infer in arrays, promises, tuples, function parameters and template literal types.',
      pocket: 'infer names a piece of the matched type so the true branch can return it.',
    },
    {
      q: 'What is a distributive conditional type, and how do you turn distribution off?',
      a: 'When the checked type is a naked type parameter and it receives a union, TypeScript evaluates the conditional once per member and unions the results. That is why `Exclude<"a" | "b", "a">` gives `"b"`. Distribution only happens for a naked parameter, not for `T[]` or a wrapped form. To turn it off, wrap both sides in a tuple: `[T] extends [U] ? X : Y`. Then the union is checked as a whole and matches only if every member fits.',
      pocket: 'A naked T maps over unions; [T] extends [U] checks the union as one type.',
    },
    {
      q: 'Why does `T extends never ? true : false` not detect never?',
      a: 'never is the empty union. A distributive conditional maps over the members of the union, and never has zero members, so the result is never without the check ever running. Wrapping fixes it: `[T] extends [never] ? true : false`. With the wrapper the check runs once on the tuple `[never]`, which is assignable to `[never]`, so the result is true. This is a common trick question.',
      pocket: 'never is an empty union, so distribution returns never; wrap it in a tuple.',
    },
    {
      q: 'Where have you used conditional types in real code?',
      a: 'The most common case is deriving types from values instead of writing them twice: `z.infer<typeof schema>`, `ReturnType<typeof createStore>`, or `Awaited<ReturnType<typeof fetchUser>>`. I also use them in generic helpers, for example to make a return type depend on an option, or to extract the payload type of an action from a union. In Atlas the HTTP client returns `z.output<S>`, so the schema passed in decides the result type. I keep them small and test them with type-level assertions.',
      pocket: 'Mostly to derive types from schemas and functions instead of duplicating them.',
    },
  ],
});

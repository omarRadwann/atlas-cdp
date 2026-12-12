/**
 * WHAT   Lesson: `unknown` vs `any` (and `never`): top types, bottom type, and why `any` spreads.
 * WHY    "Why is any bad, and what do you use instead?" is asked in almost every TS interview.
 *        Atlas bans `any` by lint and uses `unknown` at every boundary.
 * TOPIC  Advanced TypeScript: the type hierarchy, assignability, `unknown` narrowing,
 *        unchecked casts, `catch (error: unknown)`.
 * HOW    The demo runs two real functions on the same payload: one trusts the data with an
 *        unchecked cast (what `any` does), the other starts from `unknown` and must narrow.
 *        The reader picks payloads and sees one crash or return garbage while the other reports.
 * TRADE-OFF  `unknown` costs a few lines of checks (or a schema). That cost is the point: it is
 *        where the bugs would have been.
 * SAY IT "any turns the checker off and spreads; unknown accepts anything but makes you prove the type before you use it."
 * SEE    apps/portal/src/features/learn/lib/progress.ts, apps/portal/src/shared/api/api-exception.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button } from '@atlas/ui';
import { useState } from 'react';
import { Callout, CodeBlock, Compare } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

// --- Type tests: the type hierarchy -----------------------------------------------------------------
/* eslint-disable @typescript-eslint/no-redundant-type-constituents -- these types demonstrate exactly that redundancy. */
export type TypeChecks = [
  // unknown is the top type: it absorbs every other type in a union...
  Expect<Equal<unknown | string, unknown>>,
  // ...and disappears in an intersection.
  Expect<Equal<unknown & string, string>>,
  // never is the bottom type: the opposite.
  Expect<Equal<never | string, string>>,
  Expect<Equal<never & string, never>>,
  // unknown has no known keys; never (the empty type) has every key.
  Expect<Equal<keyof unknown, never>>,
  Expect<Equal<keyof never, string | number | symbol>>,
];
/* eslint-enable @typescript-eslint/no-redundant-type-constituents */
/** Never called: it exists so the compiler proves these lines are errors. */
export function compileTimeProof(fromUnknown: unknown): string {
  // @ts-expect-error -- unknown is not assignable to string without a check.
  const notAllowed: string = fromUnknown;
  // @ts-expect-error -- you cannot call methods on unknown.
  fromUnknown.toUpperCase(); // eslint-disable-line @typescript-eslint/no-unsafe-call -- this line exists to prove the compile error.
  const allowed: string = typeof fromUnknown === 'string' ? fromUnknown.toUpperCase() : '';
  return notAllowed + allowed;
}

// --- The two functions the demo runs ---------------------------------------------------------------
interface OrderPayload {
  customer: { name: string };
  total: number;
}

/** Trusts the data. `as OrderPayload` is an unchecked cast: it behaves like `any` at runtime. */
function summaryTrusting(raw: unknown): string {
  const data = raw as OrderPayload; // PITFALL: no check happens here; the compiler simply believes us.
  return `${data.customer.name.toUpperCase()} paid ${data.total.toFixed(2)} AED`;
}

/** Starts from unknown, so the compiler forces every check before use. */
function summarySafe(raw: unknown): { ok: true; text: string } | { ok: false; reason: string } {
  if (typeof raw !== 'object' || raw === null) return { ok: false, reason: 'not an object' };
  if (!('customer' in raw) || typeof raw.customer !== 'object' || raw.customer === null)
    return { ok: false, reason: 'customer is missing' };
  if (!('name' in raw.customer) || typeof raw.customer.name !== 'string')
    return { ok: false, reason: 'customer.name is not a string' };
  if (!('total' in raw) || typeof raw.total !== 'number' || !Number.isFinite(raw.total))
    return { ok: false, reason: 'total is not a number' };
  return { ok: true, text: `${raw.customer.name.toUpperCase()} paid ${raw.total.toFixed(2)} AED` };
}

const PAYLOADS: Record<string, unknown> = {
  'good order': { customer: { name: 'Lina Haddad' }, total: 129.5 },
  'total as string': { customer: { name: 'Omar Saleh' }, total: '129.5' },
  'no customer': { total: 40 },
  'name is a number': { customer: { name: 42 }, total: 10 },
  'old API shape': { customerName: 'Maya Nasser', amount: 99 },
};

function run(fn: () => string): { ok: true; text: string } | { ok: false; reason: string } {
  try {
    return { ok: true, text: fn() };
  } catch (error) {
    // In a catch clause `error` is unknown (useUnknownInCatchVariables): narrow it first.
    return { ok: false, reason: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
}

function Demo() {
  const [name, setName] = useState('good order');
  const payload = PAYLOADS[name];
  const trusting = run(() => summaryTrusting(payload));
  const safe = summarySafe(payload);

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Pick a payload from the &ldquo;server&rdquo;. Both functions compile. Only one of them is honest about it.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Payloads">
        {Object.keys(PAYLOADS).map((key) => (
          <Button
            key={key}
            size="sm"
            variant={key === name ? 'primary' : 'outline'}
            aria-pressed={key === name}
            onClick={() => setName(key)}
          >
            {key}
          </Button>
        ))}
      </div>
      <CodeBlock title="payload" language="json" code={JSON.stringify(payload, null, 2)} />
      <div aria-live="polite">
        <Compare
          beforeLabel="raw as OrderPayload (like any)"
          afterLabel="raw: unknown, then narrow"
          before={
            trusting.ok ? (
              <Badge tone={name === 'good order' ? 'success' : 'warning'}>{trusting.text}</Badge>
            ) : (
              <Badge tone="danger">Crash: {trusting.reason}</Badge>
            )
          }
          after={
            safe.ok ? <Badge tone="success">{safe.text}</Badge> : <Badge tone="warning">Rejected: {safe.reason}</Badge>
          }
          note="Look at 'total as string': the trusting version crashes deep inside, far from the cause. The unknown version names the bad field."
        />
      </div>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        Both <code>any</code> and <code>unknown</code> accept every value. The difference is what you may do{' '}
        <em>with</em> the value.
      </p>
      <ul>
        <li>
          <code>any</code> turns type checking <strong>off</strong>. You can read any property, call it, pass it
          anywhere. Errors move from compile time to runtime.
        </li>
        <li>
          <code>unknown</code> is the safe <strong>top type</strong>. You can store it and pass it on, but you must
          narrow it (typeof, in, a guard, a schema) before you use it.
        </li>
        <li>
          <code>never</code> is the <strong>bottom type</strong>: no value has it. It is assignable to everything, and
          nothing (except never) is assignable to it. It shows up as the empty union and in exhaustive checks.
        </li>
      </ul>
      <CodeBlock
        title="any spreads, unknown stops"
        highlight={[2, 3, 6]}
        code={`const a: any = JSON.parse(text);
const name = a.customer.name;     // name: any  (the any spreads)
takesNumber(a.total);             // compiles, even if total is "129.5"

const u: unknown = JSON.parse(text);
u.customer;                       // error: 'u' is of type 'unknown'
if (typeof u === 'object' && u !== null && 'customer' in u) {
  u.customer;                     // OK: narrowed to object & Record<'customer', unknown>
}`}
      />
      <h3>Where any sneaks in</h3>
      <ul>
        <li>
          <code>JSON.parse</code>, <code>response.json()</code> and some old library types return <code>any</code>.
          Annotate the result as <code>unknown</code> right away.
        </li>
        <li>
          <code>catch (error)</code> is <code>unknown</code> with <code>useUnknownInCatchVariables</code> (part of
          strict). Narrow with <code>instanceof Error</code>.
        </li>
        <li>
          <code>as T</code> is an unchecked cast: like any, it is a promise to the compiler that nothing verifies.
          Prefer a guard or a schema; when a cast is needed, add a <code>WHY</code> comment.
        </li>
      </ul>
      <Callout tone="info">
        Atlas turns on <code>@typescript-eslint/no-explicit-any</code> and the <code>no-unsafe-*</code> rules, and the
        HttpClient parses every response with zod. By convention every cast in Atlas carries a <code>WHY</code> comment.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/unknown-vs-any',
  track: 'typescript',
  order: 7,
  title: 'unknown vs any (and never)',
  summary:
    'any switches checking off and spreads through your code; unknown accepts anything but forces you to narrow; never is the empty type.',
  sayIt:
    'any turns the checker off and spreads to everything it touches; unknown is the safe top type that accepts anything but makes me prove the type before I use it.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lib/progress.ts',
      note: 'JSON.parse result stored as unknown, then narrowed with Array.isArray.',
    },
    {
      path: 'apps/portal/src/shared/api/api-exception.ts',
      note: 'toApiError(error: unknown): turning an unknown thrown value into a typed union.',
    },
    {
      path: 'packages/config/eslint.js',
      note: 'typescript-eslint strict-type-checked rules forbid any and unsafe member access.',
    },
  ],
  questions: [
    {
      q: 'What is the difference between `any` and `unknown`?',
      a: 'Both can hold any value. `any` disables type checking: you can access properties, call it and assign it to anything, and the any type spreads to every value derived from it. `unknown` is type-safe: you can only assign it to `unknown` or `any`, and you must narrow it before using it. So `unknown` is the right type for data you have not checked yet, such as JSON, storage or caught errors. With `unknown` the compiler points at every place a check is needed.',
      pocket: 'any skips checks and spreads; unknown forces a check before use.',
    },
    {
      q: 'What is `never` used for?',
      a: 'never is the type with no values. It is the result of a function that always throws or never returns, the type left after all cases of a union are handled, and the empty union that conditional and mapped types use to remove members or keys. never is assignable to every type, but no other type is assignable to never. So a call to `assertNever(x: never)` compiles only when x has been narrowed to nothing, which gives exhaustiveness checks.',
      pocket: 'never is the empty type: for unreachable code, exhaustiveness and filtering.',
    },
    {
      q: 'Is `as` a type cast? When is it acceptable?',
      a: '`as` is a type assertion: it tells the compiler to treat a value as another type, with no runtime check. It only allows assertions between types that overlap; for unrelated types you would need `as unknown as T`, which is a strong warning sign. It is acceptable when you know more than the compiler and the knowledge is local and obvious, for example a DOM element you just created, or after a check the compiler cannot follow. Document why, and prefer a guard, a schema or `satisfies` when possible.',
      pocket: '`as` is an unchecked promise to the compiler; use it rarely and say why.',
    },
  ],
});

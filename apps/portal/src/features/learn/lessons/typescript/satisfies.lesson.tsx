/**
 * WHAT   Lesson: `satisfies` vs a type annotation vs `as`, and `as const satisfies`.
 * WHY    Config objects (routes, palettes, permission maps, registries) need two things at once:
 *        a check against a shape, and the exact inferred type for later use. Only `satisfies` gives both.
 * TOPIC  Advanced TypeScript: contextual typing, excess property checks, widening, `as const`.
 * HOW    The demo has a small colour palette and four ways to declare it. The reader breaks it
 *        (removes a key, puts a number in) and sees, for each way, whether the compiler complains
 *        and what type `palette.primary` gets. Every cell is proven by type tests in this file.
 * TRADE-OFF  `satisfies` does not change the declared type, so APIs that want the wide type still
 *        need an annotation at the boundary.
 * SAY IT "An annotation checks and widens, as hides errors, satisfies checks and keeps the precise type."
 * SEE    packages/domain/src/auth/permissions.ts, apps/portal/src/features/learn/lessons/typescript/lib/type-model.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge } from '@atlas/ui';
import { useState } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

type Tone = 'primary' | 'danger' | 'success';

// --- Proof for every cell of the demo table ----------------------------------------------------------
export const annotated: Record<Tone, string> = { primary: '#4f46e5', danger: '#b91c1c', success: '#15803d' };
export const casted = { primary: '#4f46e5', danger: '#b91c1c', success: '#15803d' } as Record<Tone, string>;
export const satisfied = { primary: '#4f46e5', danger: '#b91c1c', success: '#15803d' } satisfies Record<Tone, string>;
export const constSatisfied = { primary: '#4f46e5', danger: '#b91c1c', success: '#15803d' } as const satisfies Record<
  Tone,
  string
>;

export type TypeChecks = [
  Expect<Equal<typeof annotated.primary, string>>,
  Expect<Equal<typeof casted.primary, string>>,
  Expect<Equal<typeof satisfied.primary, string>>,
  Expect<Equal<typeof constSatisfied.primary, '#4f46e5'>>,
];

/** Never called: the compiler checks the @ts-expect-error lines. */
export function missingKeyProof() {
  // @ts-expect-error -- annotation: property 'danger' is missing.
  const a: Record<Tone, string> = { primary: '#4f46e5', success: '#15803d' };
  const b = { primary: '#4f46e5', success: '#15803d' } as Record<Tone, string>; // NO error: the cast hides it
  // @ts-expect-error -- satisfies: property 'danger' is missing.
  const c = { primary: '#4f46e5', success: '#15803d' } satisfies Record<Tone, string>;
  return [a, b, c];
}
export function wrongValueProof() {
  // @ts-expect-error -- annotation: number is not assignable to string.
  const a: Record<Tone, string> = { primary: '#4f46e5', danger: '#b91c1c', success: 1 };
  // @ts-expect-error -- as: the types do not overlap enough ("conversion may be a mistake").
  const b = { primary: '#4f46e5', danger: '#b91c1c', success: 1 } as Record<Tone, string>;
  // @ts-expect-error -- satisfies: number is not assignable to string.
  const c = { primary: '#4f46e5', danger: '#b91c1c', success: 1 } satisfies Record<Tone, string>;
  return [a, b, c];
}

// --- Demo model (mirrors the proofs above) ------------------------------------------------------------
type Mode = 'annotation' | 'as' | 'satisfies' | 'as const satisfies';
const MODES: readonly Mode[] = ['annotation', 'as', 'satisfies', 'as const satisfies'];

function declaration(mode: Mode, missing: boolean, wrong: boolean): string {
  const body = `{\n  primary: '#4f46e5',${missing ? '' : `\n  danger: '#b91c1c',`}\n  success: ${wrong ? '1' : "'#15803d'"},\n}`;
  switch (mode) {
    case 'annotation':
      return `const palette: Record<Tone, string> = ${body};`;
    case 'as':
      return `const palette = ${body} as Record<Tone, string>;`;
    case 'satisfies':
      return `const palette = ${body} satisfies Record<Tone, string>;`;
    case 'as const satisfies':
      return `const palette = ${body} as const satisfies Record<Tone, string>;`;
  }
}

function verdict(
  mode: Mode,
  missing: boolean,
  wrong: boolean,
): { error: string | null; primary: string; danger: string } {
  const primary = mode === 'as const satisfies' ? "'#4f46e5'" : 'string';
  if (wrong) {
    return {
      error:
        mode === 'as' ? 'Conversion of type ... may be a mistake' : "Type 'number' is not assignable to type 'string'",
      primary,
      danger: '-',
    };
  }
  if (missing) {
    if (mode === 'as') return { error: null, primary, danger: 'string (but undefined at runtime!)' };
    return { error: "Property 'danger' is missing", primary, danger: '-' };
  }
  return { error: null, primary, danger: mode === 'as const satisfies' ? "'#b91c1c'" : 'string' };
}

function Demo() {
  const [missing, setMissing] = useState(false);
  const [wrong, setWrong] = useState(false);
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Break the palette with the switches. Compare what each declaration style reports and what type you get back.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <LabeledSwitch label="Forget the danger key" checked={missing} onCheckedChange={setMissing} />
        <LabeledSwitch label="Put a number in success" checked={wrong} onCheckedChange={setWrong} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2" aria-live="polite">
        {MODES.map((mode) => {
          const result = verdict(mode, missing, wrong);
          return (
            <div key={mode} className="grid content-start gap-2 rounded-md border p-3">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {mode}
                {result.error ? (
                  <Badge tone="danger">compile error</Badge>
                ) : (
                  <Badge tone={missing && mode === 'as' ? 'warning' : 'success'}>compiles</Badge>
                )}
              </p>
              <CodeBlock code={declaration(mode, missing, wrong)} />
              {result.error ? <p className="font-mono text-xs text-danger">{result.error}</p> : null}
              <p className="font-mono text-xs">
                typeof palette.primary: {result.primary}
                <br />
                typeof palette.danger: {result.danger}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>There are three ways to connect a value to a type. They look alike but do different things.</p>
      <ul>
        <li>
          <strong>Annotation</strong> <code>const x: T = value</code>: checks the value against T, then the variable{' '}
          <em>is</em> T. Any extra detail the value had is forgotten (widened to T).
        </li>
        <li>
          <strong>Assertion</strong> <code>value as T</code>: no real check, only &ldquo;do the types overlap at
          all?&rdquo;. A missing key is accepted. Use it rarely.
        </li>
        <li>
          <strong>satisfies</strong> <code>value satisfies T</code> (TypeScript 4.9+): checks the value against T,
          including excess and missing properties, but the variable keeps the type <em>inferred from the value</em>.
        </li>
      </ul>
      <CodeBlock
        title="Why keep the inferred type?"
        highlight={[6, 7]}
        code={`const routes = {
  home: '/',
  lesson: (id: string) => \`/learn/\${id}\`,
} satisfies Record<string, string | ((id: string) => string)>;

routes.lesson('typescript/satisfies'); // OK: TS knows lesson is a function
routes.home.toUpperCase();             // OK: TS knows home is a string
// With an annotation both would be 'string | ((id: string) => string)' and need checks.`}
      />
      <h3>as const satisfies</h3>
      <p>
        <code>as const</code> makes everything readonly and keeps literal types (<code>&apos;#4f46e5&apos;</code>, not{' '}
        <code>string</code>). Adding <code>satisfies</code> after it checks the shape too. This pair is the standard way
        to write config tables, registries and option lists in modern TypeScript.
      </p>
      <Callout tone="tip">
        In Atlas, <code>ROLE_PERMISSIONS</code> in the domain package and <code>OPERATIONS</code> in this track&apos;s
        type model use
        <code> satisfies</code>, so a role with a typo in a permission, or an operation with a missing field, does not
        compile, while each entry keeps its exact type.
      </Callout>
      <Callout tone="pitfall">
        <code>satisfies</code> does not change the variable&apos;s type for other code. If a function parameter needs
        the wide type, it still accepts the narrow one (narrow is assignable to wide), so this is rarely a problem.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/satisfies',
  track: 'typescript',
  order: 8,
  title: 'satisfies vs annotation vs as',
  summary:
    'satisfies checks a value against a type but keeps the precise inferred type; an annotation widens it and as skips the check.',
  sayIt:
    'An annotation checks and widens, as skips the check, and satisfies checks the shape while keeping the precise inferred type, so I use as const satisfies for config tables.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/auth/permissions.ts',
      note: 'ROLE_PERMISSIONS: a role-to-permissions table checked with satisfies.',
    },
    {
      path: 'apps/portal/src/features/learn/lessons/typescript/lib/type-model.ts',
      note: 'OPERATIONS uses as const satisfies Record<string, Operation>.',
    },
    {
      path: 'apps/portal/src/shared/feature/manifest.ts',
      note: 'defineFeature(manifest: FeatureManifest): FeatureManifest checks the shape like an annotation, and it also widens like one.',
    },
    {
      path: 'apps/portal/src/features/learn/types.ts',
      note: 'defineLesson<const T extends Track>: a generic identity function, the pre-satisfies way to check a value and keep part of its precise type (the track).',
    },
  ],
  questions: [
    {
      q: 'What does `satisfies` do, and how is it different from a type annotation?',
      a: '`value satisfies T` checks that the value is assignable to T, with the same excess-property and missing-property errors as an annotation. The difference is the resulting type: with an annotation the variable has type T, and details are lost; with satisfies the variable keeps the type inferred from the value. So you get both validation and precise types, for example literal keys and the exact function type of one entry. It was added in TypeScript 4.9.',
      pocket: 'Checks like an annotation, but keeps the inferred type.',
    },
    {
      q: 'Why is `as` dangerous compared to `satisfies`?',
      a: '`as` is an assertion. It only checks that the two types overlap in some direction, so an object that is missing a required key can be asserted to the full type without an error. The compiler then believes the key exists and the bug appears at runtime as undefined. `satisfies` does a full assignability check and reports the missing key. Use `as` only when you know something the compiler cannot, and never to silence an error.',
      pocket: '`as` lets a missing key through; satisfies reports it.',
    },
    {
      q: 'When do you combine `as const` with `satisfies`?',
      a: 'For constant tables whose exact values matter in types: route maps, colour tokens, permission tables, registries of handlers. `as const` keeps literal types and makes the object readonly, so you can derive unions like `keyof typeof table` or `(typeof list)[number]`. `satisfies` then checks that every entry matches the expected shape. The order is `as const satisfies T`, because satisfies must check the final, constant value.',
      pocket: 'as const keeps literals, satisfies checks the shape: ideal for config tables.',
    },
  ],
});

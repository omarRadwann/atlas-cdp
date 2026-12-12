/**
 * WHAT   A tiny runtime model of TypeScript types (primitives, arrays, promises, functions, unions)
 *        and of how a conditional type with `infer` is evaluated, step by step.
 * WHY    The conditional-types demo lets the reader pick an input type and watch distribution,
 *        matching and `infer` binding happen one step at a time.
 * TOPIC  Advanced TypeScript: conditional types, distributive conditional types, `infer`.
 * HOW    A type is a list of union members (`Atom[]`). An operation has a pattern matcher: for one
 *        atom it says "matches, and infer binds U = ..." or "does not match". Distributive mode
 *        runs the matcher per member and unions the results; wrapped mode (`[T] extends [P]`)
 *        checks the whole union at once.
 * TRADE-OFF  It is a model of a few patterns, not the real checker. The lesson file has type
 *        tests so the real compiler confirms every preset result.
 * SAY IT "A conditional type on a naked type parameter is a map over the union."
 * SEE    apps/portal/src/features/learn/lessons/typescript/conditional-types-and-infer.lesson.tsx
 */
import type { Step } from './StepList.tsx';

export type Atom =
  | { readonly kind: 'prim'; readonly name: string }
  | { readonly kind: 'array'; readonly of: readonly Atom[] }
  | { readonly kind: 'promise'; readonly of: readonly Atom[] }
  | { readonly kind: 'fn'; readonly returns: readonly Atom[] };

/** A union type; an empty list is `never`. */
export type TypeValue = readonly Atom[];

export const prim = (name: string): Atom => ({ kind: 'prim', name });
export const arr = (...of: Atom[]): Atom => ({ kind: 'array', of });
export const promise = (...of: Atom[]): Atom => ({ kind: 'promise', of });
export const fn = (...returns: Atom[]): Atom => ({ kind: 'fn', returns });

/** Prints a type the way TypeScript would show it. @example format([prim('string'), arr(prim('number'))]) // 'string | number[]' */
export function format(type: TypeValue): string {
  if (type.length === 0) return 'never';
  return type.map(formatAtom).join(' | ');
}

function formatAtom(atom: Atom): string {
  switch (atom.kind) {
    case 'prim':
      return atom.name;
    case 'array':
      return atom.of.length > 1 ? `(${format(atom.of)})[]` : `${format(atom.of)}[]`;
    case 'promise':
      return `Promise<${format(atom.of)}>`;
    case 'fn':
      return `(() => ${format(atom.returns)})`;
  }
}

/** Removes duplicate members (TypeScript does the same when it builds a union). */
export function union(types: readonly TypeValue[]): TypeValue {
  const seen = new Map<string, Atom>();
  for (const type of types) for (const atom of type) seen.set(formatAtom(atom), atom);
  return [...seen.values()];
}

/** The result of matching one atom against a pattern. */
type Match = { readonly matched: true; readonly bound: TypeValue | null } | { readonly matched: false };

export interface Operation {
  /** Name and definition shown to the reader. */
  readonly name: string;
  readonly definition: string;
  /** The `extends` pattern as text, e.g. `(infer U)[]`. */
  readonly pattern: string;
  /** Text of the true branch, e.g. `U`. */
  readonly whenTrue: string;
  readonly whenFalse: string;
  readonly match: (atom: Atom) => Match;
  /** The true branch, given what `infer` bound (null if the pattern has no infer). */
  readonly trueResult: (bound: TypeValue | null, input: TypeValue) => TypeValue;
  readonly falseResult: (input: TypeValue) => TypeValue;
}

const isNullish = (atom: Atom) => atom.kind === 'prim' && (atom.name === 'null' || atom.name === 'undefined');

export const OPERATIONS = {
  ElementType: {
    name: 'ElementType',
    definition: 'type ElementType<T> = T extends (infer U)[] ? U : T;',
    pattern: '(infer U)[]',
    whenTrue: 'U',
    whenFalse: 'T',
    match: (atom) => (atom.kind === 'array' ? { matched: true, bound: atom.of } : { matched: false }),
    trueResult: (bound) => bound ?? [],
    falseResult: (input) => input,
  },
  Unwrap: {
    name: 'Unwrap',
    definition: 'type Unwrap<T> = T extends Promise<infer U> ? U : T;',
    pattern: 'Promise<infer U>',
    whenTrue: 'U',
    whenFalse: 'T',
    match: (atom) => (atom.kind === 'promise' ? { matched: true, bound: atom.of } : { matched: false }),
    trueResult: (bound) => bound ?? [],
    falseResult: (input) => input,
  },
  ReturnOf: {
    name: 'ReturnOf',
    definition: 'type ReturnOf<T> = T extends (...args: never[]) => infer R ? R : never;',
    pattern: '(...args: never[]) => infer R',
    whenTrue: 'R',
    whenFalse: 'never',
    match: (atom) => (atom.kind === 'fn' ? { matched: true, bound: atom.returns } : { matched: false }),
    trueResult: (bound) => bound ?? [],
    falseResult: () => [],
  },
  NonNull: {
    name: 'NonNull',
    definition: 'type NonNull<T> = T extends null | undefined ? never : T;',
    pattern: 'null | undefined',
    whenTrue: 'never',
    whenFalse: 'T',
    match: (atom) => (isNullish(atom) ? { matched: true, bound: null } : { matched: false }),
    trueResult: () => [],
    falseResult: (input) => input,
  },
  IsString: {
    name: 'IsString',
    definition: "type IsString<T> = T extends string ? 'yes' : 'no';",
    pattern: 'string',
    whenTrue: "'yes'",
    whenFalse: "'no'",
    match: (atom) =>
      atom.kind === 'prim' && atom.name === 'string' ? { matched: true, bound: null } : { matched: false },
    trueResult: () => [prim("'yes'")],
    falseResult: () => [prim("'no'")],
  },
} as const satisfies Record<string, Operation>;

export type OperationName = keyof typeof OPERATIONS;

/**
 * Evaluates `Op<input>` and returns the steps and the final type.
 * @example evaluate(OPERATIONS.ElementType, [prim('string'), arr(prim('number'))], true).result // string | number
 */
export function evaluate(op: Operation, input: TypeValue, distributive: boolean): { steps: Step[]; result: TypeValue } {
  const steps: Step[] = [{ code: `${op.name}<${format(input)}>`, note: `Start. ${op.definition}` }];

  if (input.length === 0) {
    if (distributive) {
      steps.push({
        code: 'never',
        note: 'never is the empty union. Distribution maps over zero members, so the result is never.',
      });
      return { steps, result: [] };
    }
  }

  if (distributive) {
    if (input.length > 1) {
      steps.push({
        code: input.map((atom) => `${op.name}<${formatAtom(atom)}>`).join(' | '),
        note: 'T is a naked type parameter and the input is a union, so TypeScript distributes: it applies the type to each member separately.',
      });
    }
    const parts: TypeValue[] = [];
    for (const atom of input) {
      const one = [atom];
      const match = op.match(atom);
      const head = `${formatAtom(atom)} extends ${op.pattern}`;
      if (match.matched) {
        const result = op.trueResult(match.bound, one);
        steps.push({
          code: `${head} ? ${op.whenTrue} : ${op.whenFalse}  =>  ${format(result)}`,
          note: match.bound
            ? `Matches. infer binds ${op.whenTrue} = ${format(match.bound)}, and the true branch is taken.`
            : 'Matches, so the true branch is taken.',
        });
        parts.push(result);
      } else {
        const result = op.falseResult(one);
        steps.push({
          code: `${head} ? ${op.whenTrue} : ${op.whenFalse}  =>  ${format(result)}`,
          note: 'Does not match, so the false branch is taken.',
        });
        parts.push(result);
      }
    }
    const result = union(parts);
    if (input.length > 1) {
      steps.push({
        code: format(result),
        note: 'Join the member results into one union. never disappears from a union.',
      });
    }
    return { steps, result };
  }

  // Wrapped: [T] extends [Pattern] checks the whole union as one type.
  const matches = input.map((atom) => op.match(atom));
  const allMatch = input.length > 0 && matches.every((m) => m.matched);
  const head = `[${format(input)}] extends [${op.pattern}]`;
  if (input.length === 0) {
    steps.push({
      code: `${head}  =>  true`,
      note: 'Wrapped never is not distributed. never is assignable to everything, so the check is true.',
    });
  } else if (allMatch) {
    steps.push({
      code: head,
      note: 'Wrapped in a tuple, T is not distributed. Every member fits the pattern, so the whole union matches.',
    });
  } else {
    steps.push({
      code: head,
      note: 'Wrapped in a tuple, T is not distributed. At least one member does not fit, so the WHOLE check is false.',
    });
  }
  const bound = allMatch ? union(matches.flatMap((m) => ('bound' in m && m.bound ? [m.bound] : []))) : null;
  const hasInfer = op.whenTrue === 'U' || op.whenTrue === 'R';
  const result =
    input.length === 0
      ? op.trueResult(hasInfer ? [] : null, input)
      : allMatch
        ? op.trueResult(hasInfer ? bound : null, input)
        : op.falseResult(input);
  steps.push({
    code: format(result),
    note:
      allMatch || input.length === 0
        ? hasInfer && bound
          ? `infer binds ${op.whenTrue} = ${format(bound)} (a union of all matches).`
          : 'True branch.'
        : 'False branch, applied to the whole input.',
  });
  return { steps, result };
}

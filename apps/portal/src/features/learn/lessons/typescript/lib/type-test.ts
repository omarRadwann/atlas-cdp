/**
 * WHAT   Two tiny type-level test helpers: `Equal<A, B>` and `Expect<T>`.
 * WHY    The TypeScript lessons make claims such as "this type becomes `string | number`".
 *        Each lesson file writes those claims as type tests, so `pnpm typecheck` proves them.
 *        If a claim is wrong, the build fails; the lesson cannot lie.
 * TOPIC  Advanced TypeScript: type-level testing.
 * HOW    `Equal` compares two types with a trick: two generic functions are only assignable
 *        when their types are exactly the same (it does not treat `any` as equal to everything).
 *        `Expect<T extends true>` only accepts `true`, so `Expect<Equal<X, Y>>` errors when X is not Y.
 * TRADE-OFF  The `Equal` trick depends on compiler internals; it is the same one used by
 *        type-challenges and many libraries, and it is stable across TypeScript versions.
 * SAY IT "We test types the same way we test values: write the expected result and let the compiler check it."
 * SEE    learn/typescript/conditional-types-and-infer
 */

/** `true` when A and B are exactly the same type. @example type T = Equal<string, string>; // true */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the Equal trick needs these one-use type parameters.
export type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** Accepts only `true`. @example type _ = Expect<Equal<1, 1>>; */
export type Expect<T extends true> = T;

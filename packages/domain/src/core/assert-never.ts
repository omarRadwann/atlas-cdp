/**
 * WHAT   `assertNever`: a helper that makes a `switch` over a union exhaustive.
 * WHY    When someone adds a new member to a union, every switch that forgot it should fail
 *        to compile, not silently do nothing.
 * TOPIC  Advanced TypeScript: exhaustiveness checking with `never`.
 * HOW    In the `default` branch the value has type `never` only if every case was handled.
 *        Passing a non-never value to this function is a compile error.
 * TRADE-OFF  None at run time; it also throws, so a bad value from outside is still caught.
 * SAY IT "assertNever turns 'I forgot a case' from a run-time bug into a compile error."
 * SEE    learn/typescript/discriminated-unions
 */

/**
 * Fails to compile when a union is not fully handled; throws if reached at run time.
 * @example
 * switch (error.kind) {
 *   case 'network': return 'Offline';
 *   // ...every other case...
 *   default: return assertNever(error);
 * }
 */
export function assertNever(value: never, message = 'Unexpected value'): never {
  throw new Error(`${message}: ${JSON.stringify(value)}`);
}

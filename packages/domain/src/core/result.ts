/**
 * WHAT   A `Result<T, E>` type: either `{ ok: true, value }` or `{ ok: false, error }`.
 * WHY    Expected failures (validation, a 404) are normal data, not exceptions. Returning them
 *        makes the caller handle both paths, and TypeScript checks that it does.
 * TOPIC  Advanced TypeScript: discriminated unions; functional error handling.
 * HOW    The `ok` boolean is the discriminant. After `if (r.ok)` TypeScript narrows to the
 *        success branch, so `r.value` is typed and `r.error` does not exist.
 * TRADE-OFF  More verbose than throwing. We still throw for real bugs (programmer errors).
 * SAY IT "Result makes failure part of the type, so the compiler reminds you to handle it."
 * SEE    learn/typescript/discriminated-unions
 */

export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;

/**
 * Wraps a value in a success result.
 * @example
 * return ok(user);
 */
export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

/**
 * Wraps an error in a failure result.
 * @example
 * return err({ kind: 'cycle' });
 */
export function err<E>(error: E): Err<E> {
  return { ok: false, error };
}

/**
 * Changes the value inside a success result; a failure passes through unchanged.
 * @example
 * mapResult(ok(2), (n) => n * 10); // ok(20)
 */
export function mapResult<T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
  return result.ok ? ok(fn(result.value)) : result;
}

/**
 * Returns the value, or the fallback when the result is a failure.
 * @example
 * unwrapOr(err('x'), 0); // 0
 */
export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return result.ok ? result.value : fallback;
}

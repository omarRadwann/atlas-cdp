/**
 * WHAT   `ApiError`: every way a call to the back end can fail, as one discriminated union.
 * WHY    Components should not inspect raw `Response` or `TypeError` objects. They get one
 *        typed error and switch on `kind`.
 * TOPIC  Advanced TypeScript: discriminated unions and type guards.
 * HOW    Four kinds: `network` (no response), `http` (status code), `validation` (the
 *        response did not match the zod schema) and `aborted` (we cancelled it).
 *        `isApiError` is a type guard so `catch (e: unknown)` can be narrowed safely.
 * TRADE-OFF  A class hierarchy (`class HttpError extends Error`) gives stack traces, but plain
 *        objects are serialisable (Redux, devtools) and work with exhaustive switches.
 * SAY IT "We normalise every failure at the boundary into one union, so the UI has one shape to handle."
 * SEE    apps/portal/src/shared/api/http-client.ts, learn/typescript/type-guards-and-assertions
 */
import { assertNever } from './assert-never.ts';

export type ApiError =
  | { readonly kind: 'network'; readonly message: string }
  | {
      readonly kind: 'http';
      readonly status: number;
      readonly code: string;
      readonly message: string;
    }
  | {
      readonly kind: 'validation';
      readonly message: string;
      readonly issues: readonly { readonly path: string; readonly message: string }[];
    }
  | { readonly kind: 'aborted' };

export type ApiErrorKind = ApiError['kind'];

const KINDS: ReadonlySet<string> = new Set<ApiErrorKind>(['network', 'http', 'validation', 'aborted']);

/**
 * Type guard: true when the unknown value is an ApiError.
 * @example
 * try { await http.get(...) } catch (e) { if (isApiError(e)) show(e) }
 */
export function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    typeof value.kind === 'string' &&
    KINDS.has(value.kind)
  );
}

/**
 * Returns a short, human message for any ApiError.
 * @example
 * apiErrorMessage({ kind: 'aborted' }); // 'The request was cancelled.'
 */
export function apiErrorMessage(error: ApiError): string {
  switch (error.kind) {
    case 'network':
      return `Network problem: ${error.message}`;
    case 'http':
      return `${error.status}: ${error.message}`;
    case 'validation':
      return `Unexpected data from the server: ${error.message}`;
    case 'aborted':
      return 'The request was cancelled.';
    default:
      return assertNever(error);
  }
}

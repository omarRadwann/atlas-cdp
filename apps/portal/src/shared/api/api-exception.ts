/**
 * WHAT   `ApiException`: an Error that carries a typed `ApiError`.
 * WHY    Lint rules (and good practice) say: only throw Error objects, so stack traces exist.
 *        But the UI wants the plain, serialisable `ApiError` union. This class carries both.
 * TOPIC  Error handling; `unknown` in catch; type guards.
 * HOW    HttpClient throws `ApiException`. `toApiError(e)` turns ANY caught value into an
 *        ApiError, so a `catch (e: unknown)` never needs a cast.
 *        TanStack Query is told (in `app/query-client.ts`) that its error type is ApiException.
 * TRADE-OFF  Two shapes for one error; we keep the plain union as the main currency.
 * SAY IT "Catch gives you unknown; one helper narrows it to our error union."
 * SEE    packages/domain/src/core/api-error.ts, learn/typescript/unknown-vs-any
 */
import { isApiError, type ApiError } from '@atlas/domain';

export class ApiException extends Error {
  override readonly name = 'ApiException';
  constructor(readonly apiError: ApiError) {
    super(apiError.kind === 'aborted' ? 'Request aborted' : apiError.message);
  }
}

/**
 * Turns any thrown value into an ApiError.
 * @example
 * try { await http.get('/x', Schema) } catch (e) { const error = toApiError(e) }
 */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiException) return error.apiError;
  if (isApiError(error)) return error;
  if (error instanceof DOMException && error.name === 'AbortError') return { kind: 'aborted' };
  if (error instanceof Error) return { kind: 'network', message: error.message };
  return { kind: 'network', message: String(error) };
}

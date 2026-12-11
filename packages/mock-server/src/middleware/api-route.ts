/**
 * WHAT   `apiRoute`: wraps an MSW resolver with the shared server behaviour.
 * WHY    Every mock endpoint should behave like a real server: it takes time, it can fail,
 *        and it checks permissions. Writing that in every handler would repeat code.
 * TOPIC  Middleware / Decorator pattern; higher-order functions; MSW resolvers.
 * HOW    `apiRoute({ permission }, resolver)` returns a new resolver that:
 *        1. waits a random latency (dev settings, 150-600 ms by default);
 *        2. fails on purpose for `?fail=network`, `?fail=<status>` or the dev error rate;
 *        3. reads the session from the bearer token: 401 if missing, 403 if the role lacks
 *           the permission (pass `permission: null` for public endpoints);
 *        4. calls your resolver with `{ ...info, session, url }`.
 * TRADE-OFF  Wrapping hides the order of steps a little; in return every endpoint gets the
 *        same rules and a new rule is added in one place.
 * SAY IT "Cross-cutting concerns like latency and auth live in one middleware, not in every handler."
 * SEE    packages/mock-server/src/session/handlers.ts, learn/patterns/decorator
 */
import { hasPermission, type Permission, type Session } from '@atlas/domain';
import {
  HttpResponse,
  delay,
  type HttpRequestResolverExtras,
  type HttpResponseResolver,
  type PathParams,
  type ResponseResolverInfo,
} from 'msw';
import { getSettings } from '../db/settings.ts';
import { sessionFromRequest } from '../db/sessions.ts';

export type ApiContext<Params extends PathParams> = ResponseResolverInfo<HttpRequestResolverExtras<Params>> & {
  /** The caller's session, or null for public endpoints without a token. */
  readonly session: Session | null;
  /** The parsed request URL (read query params from `url.searchParams`). */
  readonly url: URL;
};

export interface ApiRouteOptions {
  /** Permission required. `null` = public endpoint (no sign-in needed). */
  readonly permission: Permission | null;
  /** Skip the artificial latency (e.g. for the dev settings endpoint). */
  readonly noLatency?: boolean;
}

/**
 * A JSON error body in the shape the HttpClient understands: `{ code, message }`.
 * @example
 * return errorResponse(404, 'not_found', 'No such customer');
 */
export function errorResponse(status: number, code: string, message: string): Response {
  return HttpResponse.json({ code, message }, { status });
}

/**
 * Wraps a resolver with latency, failure injection and permission checks.
 * @example
 * http.get('*\/api/flags', apiRoute({ permission: null }, () => HttpResponse.json(flags)))
 */
export function apiRoute<Params extends PathParams = PathParams>(
  options: ApiRouteOptions,
  resolver: (context: ApiContext<Params>) => Response | Promise<Response>,
): HttpResponseResolver<Params> {
  return async (info) => {
    const url = new URL(info.request.url);
    const settings = getSettings();

    if (!options.noLatency) {
      const { latencyMinMs: min, latencyMaxMs: max } = settings;
      const ms = min + Math.random() * Math.max(0, max - min);
      // WHY skip delay(0): an await still yields; skipping keeps tests fast and ordered.
      if (ms > 0) await delay(ms);
    }

    const fail = url.searchParams.get('fail');
    if (fail === 'network') return HttpResponse.error();
    if (fail !== null && /^\d{3}$/.test(fail)) {
      return errorResponse(Number(fail), 'injected', `Injected failure (${fail})`);
    }
    if (!options.noLatency && settings.errorRate > 0 && Math.random() < settings.errorRate) {
      return errorResponse(500, 'injected', 'Injected server error (dev panel error rate)');
    }

    const session = sessionFromRequest(info.request);
    if (options.permission !== null) {
      if (!session) return errorResponse(401, 'unauthenticated', 'Please sign in first.');
      // The real security check: the UI may hide a button, but the server must still refuse.
      if (!hasPermission(session.permissions, options.permission)) {
        return errorResponse(403, 'forbidden', `Your role needs the "${options.permission}" permission.`);
      }
    }

    return resolver({ ...info, session, url });
  };
}

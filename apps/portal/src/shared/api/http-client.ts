/**
 * WHAT   `HttpClient`: the app's only way to call the back end. A typed wrapper around `fetch`.
 * WHY    Raw `fetch` returns `any`-like JSON, treats 404 as success and throws a bare
 *        TypeError when offline. Every caller would repeat the same checks.
 * TOPIC  Adapter pattern; dependency inversion; zod parsing at the boundary; AbortSignal.
 * HOW    - Builds the URL from a base URL (`/atlas-cdp/api` in the app) plus path and query.
 *        - Adds the bearer token from `getToken()`.
 *        - Passes the caller's `AbortSignal` (TanStack Query gives one per query) so stale
 *          requests are cancelled.
 *        - Parses the JSON with the caller's zod schema: `unknown` in, typed value out.
 *        - Maps every failure to one `ApiError` kind: network, http, validation or aborted.
 *        Features depend on the `HttpClient` interface, not on `FetchHttpClient`, so tests can
 *        pass a fake and a real API only changes the base URL.
 * TRADE-OFF  A schema per call is extra code, but bad data fails at the edge with a clear
 *        message instead of deep inside a component.
 * SAY IT "Everything from the network is unknown until a schema says otherwise."
 * SEE    apps/portal/src/shared/api/clients-context.ts, learn/patterns/adapter
 */
import type { z } from 'zod';
import { ApiException } from './api-exception.ts';

export type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  /** Query string values; null and undefined are skipped. */
  query?: Record<string, QueryValue>;
  signal?: AbortSignal | undefined;
  headers?: Record<string, string>;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** What features depend on (dependency inversion). */
export interface HttpClient {
  request<S extends z.ZodType>(
    method: HttpMethod,
    path: string,
    schema: S,
    options?: RequestOptions & { body?: unknown },
  ): Promise<z.output<S>>;
  get<S extends z.ZodType>(path: string, schema: S, options?: RequestOptions): Promise<z.output<S>>;
  post<S extends z.ZodType>(path: string, body: unknown, schema: S, options?: RequestOptions): Promise<z.output<S>>;
  put<S extends z.ZodType>(path: string, body: unknown, schema: S, options?: RequestOptions): Promise<z.output<S>>;
  patch<S extends z.ZodType>(path: string, body: unknown, schema: S, options?: RequestOptions): Promise<z.output<S>>;
  delete<S extends z.ZodType>(path: string, schema: S, options?: RequestOptions): Promise<z.output<S>>;
}

export interface FetchHttpClientOptions {
  /** e.g. '/atlas-cdp/api' or 'http://localhost/api'. */
  baseUrl: string;
  /** Returns the current bearer token, or null when signed out. */
  getToken?: () => string | null;
  /** Injected for tests; defaults to the global fetch. */
  fetchFn?: typeof fetch;
}

/** Builds `base + path + ?query`. @example buildUrl('/api', '/customers', { page: 2 }) */
export function buildUrl(baseUrl: string, path: string, query?: Record<string, QueryValue>): string {
  const url = `${baseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined) params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${url}?${search}` : url;
}

async function readErrorBody(response: Response): Promise<{ code: string; message: string }> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null) {
      const code = 'code' in body && typeof body.code === 'string' ? body.code : 'http_error';
      const message = 'message' in body && typeof body.message === 'string' ? body.message : response.statusText;
      return { code, message };
    }
  } catch {
    // Not JSON; fall through.
  }
  return { code: 'http_error', message: response.statusText || 'Request failed' };
}

/**
 * The fetch-based HttpClient.
 * @example
 * const http = new FetchHttpClient({ baseUrl: '/atlas-cdp/api', getToken: () => token });
 * const flags = await http.get('/flags', FeatureFlagListSchema, { signal });
 */
export class FetchHttpClient implements HttpClient {
  private readonly baseUrl: string;
  private readonly getToken: () => string | null;
  private readonly fetchFn: typeof fetch;

  constructor(options: FetchHttpClientOptions) {
    this.baseUrl = options.baseUrl;
    this.getToken = options.getToken ?? (() => null);
    // WHY a wrapper: calling a stored `fetch` with the wrong `this` throws "Illegal invocation".
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  }

  async request<S extends z.ZodType>(
    method: HttpMethod,
    path: string,
    schema: S,
    options: RequestOptions & { body?: unknown } = {},
  ): Promise<z.output<S>> {
    const headers: Record<string, string> = { accept: 'application/json', ...options.headers };
    const token = this.getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    const hasBody = options.body !== undefined;
    if (hasBody) headers['content-type'] = 'application/json';

    let response: Response;
    try {
      response = await this.fetchFn(buildUrl(this.baseUrl, path, options.query), {
        method,
        headers,
        ...(hasBody ? { body: JSON.stringify(options.body) } : {}),
        ...(options.signal ? { signal: options.signal } : {}),
      });
    } catch (error) {
      // fetch only rejects for network failures and aborts, never for HTTP status codes.
      if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
        throw new ApiException({ kind: 'aborted' });
      }
      throw new ApiException({ kind: 'network', message: error instanceof Error ? error.message : 'Failed to fetch' });
    }

    if (!response.ok) {
      const { code, message } = await readErrorBody(response);
      throw new ApiException({ kind: 'http', status: response.status, code, message });
    }

    // 204 No Content has no body; the schema decides if `undefined` is acceptable.
    const data: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined);
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      throw new ApiException({
        kind: 'validation',
        message: `${method} ${path} returned data that does not match the schema`,
        issues: parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      });
    }
    return parsed.data;
  }

  get<S extends z.ZodType>(path: string, schema: S, options?: RequestOptions) {
    return this.request('GET', path, schema, options);
  }
  post<S extends z.ZodType>(path: string, body: unknown, schema: S, options?: RequestOptions) {
    return this.request('POST', path, schema, { ...options, body });
  }
  put<S extends z.ZodType>(path: string, body: unknown, schema: S, options?: RequestOptions) {
    return this.request('PUT', path, schema, { ...options, body });
  }
  patch<S extends z.ZodType>(path: string, body: unknown, schema: S, options?: RequestOptions) {
    return this.request('PATCH', path, schema, { ...options, body });
  }
  delete<S extends z.ZodType>(path: string, schema: S, options?: RequestOptions) {
    return this.request('DELETE', path, schema, options);
  }
}

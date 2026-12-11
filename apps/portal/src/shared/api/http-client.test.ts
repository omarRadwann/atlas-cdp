/**
 * WHAT   Tests for FetchHttpClient against the real mock back end (MSW in Node).
 * WHY    The client is the boundary of the app: every failure kind must map to the right ApiError.
 * TOPIC  Testing: MSW handler overrides with `server.use`; async errors; AbortController.
 */
import { FeatureFlagListSchema, SessionSchema } from '@atlas/domain';
import { server } from '@atlas/mock-server/node';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiException, toApiError } from './api-exception.ts';
import { buildUrl, FetchHttpClient } from './http-client.ts';

const BASE = 'http://localhost/api';

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return toApiError(error);
  }
  throw new Error('Expected the request to fail');
}

describe('buildUrl', () => {
  it('joins paths and skips empty query values', () => {
    expect(buildUrl('/api/', '/customers', { page: 2, q: undefined, city: null, vip: true })).toBe(
      '/api/customers?page=2&vip=true',
    );
  });
});

describe('FetchHttpClient', () => {
  it('parses a successful response with the schema', async () => {
    const client = new FetchHttpClient({ baseUrl: BASE });
    const flags = await client.get('/flags', FeatureFlagListSchema);
    expect(flags.map((f) => f.key)).toContain('copilot');
  });

  it('sends the bearer token and maps 403 to an http error', async () => {
    const anon = new FetchHttpClient({ baseUrl: BASE });
    const session = await anon.post('/session', { role: 'viewer' }, SessionSchema);
    const viewer = new FetchHttpClient({ baseUrl: BASE, getToken: () => session.token });
    const error = await failure(viewer.patch('/flags/copilot', { enabled: false }, z.unknown()));
    expect(error).toMatchObject({ kind: 'http', status: 403, code: 'forbidden' });
  });

  it('maps a missing token to 401', async () => {
    const client = new FetchHttpClient({ baseUrl: BASE });
    expect(await failure(client.get('/session', SessionSchema))).toMatchObject({ kind: 'http', status: 401 });
  });

  it('reports data that does not match the schema as a validation error', async () => {
    server.use(http.get('*/api/flags', () => HttpResponse.json([{ key: 'nope' }])));
    const client = new FetchHttpClient({ baseUrl: BASE });
    const error = await failure(client.get('/flags', FeatureFlagListSchema));
    expect(error.kind).toBe('validation');
    if (error.kind === 'validation') expect(error.issues.length).toBeGreaterThan(0);
  });

  it('maps a network failure (?fail=network) to a network error', async () => {
    const client = new FetchHttpClient({ baseUrl: BASE });
    expect((await failure(client.get('/flags', FeatureFlagListSchema, { query: { fail: 'network' } }))).kind).toBe(
      'network',
    );
  });

  it('maps an injected 500 to an http error', async () => {
    const client = new FetchHttpClient({ baseUrl: BASE });
    expect(await failure(client.get('/flags', FeatureFlagListSchema, { query: { fail: 500 } }))).toMatchObject({
      kind: 'http',
      status: 500,
    });
  });

  it('maps a cancelled request to aborted', async () => {
    server.use(
      http.get('*/api/flags', async () => {
        await delay('infinite');
        return HttpResponse.json([]);
      }),
    );
    const client = new FetchHttpClient({ baseUrl: BASE });
    const controller = new AbortController();
    const pending = client.get('/flags', FeatureFlagListSchema, { signal: controller.signal });
    controller.abort();
    const error = await failure(pending);
    expect(error).toEqual({ kind: 'aborted' });
  });

  it('throws ApiException instances (real Errors with a stack)', async () => {
    const client = new FetchHttpClient({ baseUrl: BASE });
    await expect(client.get('/session', SessionSchema)).rejects.toBeInstanceOf(ApiException);
  });
});

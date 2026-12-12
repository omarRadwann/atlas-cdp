/**
 * WHAT   Contract tests for the live-dashboard endpoints (summary and time series).
 * WHY    The portal parses these responses with the shared schemas; if the mock drifts from
 *        the schema, the dashboard shows an error state instead of data.
 * TOPIC  Testing MSW handlers in Node with real fetch; schema-checked responses; 400 and 403 paths.
 */
import { MetricsSummarySchema, TimeseriesSchema } from '@atlas/domain/live-dashboard';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../db/sessions.ts';
import { resetSettings } from '../db/settings.ts';
import { server } from '../node.ts';
import { buildTimeseries } from './handlers.ts';
import { metricValueAt } from './series.ts';

const API = 'http://localhost/api';

function auth(role: 'viewer' | 'admin' = 'viewer'): HeadersInit {
  return { authorization: `Bearer ${createSession(role).token}` };
}

beforeAll(() => {
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
});
afterAll(() => {
  server.close();
});

describe('GET /api/metrics/summary', () => {
  it('returns a schema-valid summary for a viewer', async () => {
    const res = await fetch(`${API}/metrics/summary?range=24h`, { headers: auth() });
    expect(res.status).toBe(200);
    const summary = MetricsSummarySchema.parse(await res.json());
    expect(summary.range).toBe('24h');
    expect(summary.topCities.length).toBeGreaterThan(0);
    // Sorted by events, biggest first.
    const events = summary.topCities.map((c) => c.events);
    expect([...events].sort((a, b) => b - a)).toEqual(events);
  });

  it('rejects an unknown range with 400 and a missing token with 401', async () => {
    expect((await fetch(`${API}/metrics/summary?range=2y`, { headers: auth() })).status).toBe(400);
    expect((await fetch(`${API}/metrics/summary?range=1h`)).status).toBe(401);
  });
});

describe('GET /api/metrics/timeseries', () => {
  it('returns range / resolution points, aligned and in time order', async () => {
    const res = await fetch(`${API}/metrics/timeseries?metric=errorRate&range=24h`, { headers: auth() });
    const series = TimeseriesSchema.parse(await res.json());
    expect(series.resolution).toBe(10);
    expect(series.points).toHaveLength(8640);
    const [first, second] = series.points;
    expect(first && second && second[0] - first[0]).toBe(10_000);
    expect((first?.[0] ?? 1) % 10_000).toBe(0);
  });

  it('validates metric, resolution and the point limit', async () => {
    const bad = await fetch(`${API}/metrics/timeseries?metric=nope&range=1h`, { headers: auth() });
    expect(bad.status).toBe(400);
    const tooMany = await fetch(`${API}/metrics/timeseries?metric=events&range=7d&resolution=1`, {
      headers: auth(),
    });
    expect(tooMany.status).toBe(400);
    expect(((await tooMany.json()) as { code: string }).code).toBe('too_many_points');
  });

  it('is deterministic: the same second gives the same value', () => {
    const now = Date.UTC(2026, 11, 1, 12, 0, 0);
    expect(buildTimeseries('events', '15m', 1, now)).toEqual(buildTimeseries('events', '15m', 1, now + 400));
    expect(metricValueAt('matchRate', now)).toBe(metricValueAt('matchRate', now + 999));
  });
});

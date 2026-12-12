/**
 * WHAT   Mock endpoints for the live dashboard: `GET /api/metrics/summary?range=` and
 *        `GET /api/metrics/timeseries?metric=&range=&resolution=`.
 * WHY    KPI tiles, the top-cities table and the history chart are server state. The live
 *        stream (`/ws/events`, already in `realtime/`) only carries new events.
 * TOPIC  MSW handlers; input validation with zod at the server boundary; 400 for bad input.
 * HOW    `apiRoute({ permission: 'dashboard:read' })` adds latency, error injection and the
 *        403 check. Query strings are parsed with the shared schemas from
 *        `@atlas/domain/live-dashboard`. Values come from `series.ts` (pure functions of time).
 *        Time-series points are aligned to the resolution, so two requests in the same
 *        second return the same points (good for caching).
 * TRADE-OFF  The server returns raw points and the client downsamples with LTTB. A real
 *        system would often downsample on the server to save bytes; here the point is to
 *        teach the client-side step and show "points in vs points drawn".
 * SAY IT "Validate query strings at the server edge and answer 400 with a reason, never a guess."
 * SEE    packages/mock-server/src/live-dashboard/series.ts, apps/portal/src/features/live-dashboard/api.ts
 */
import { CHANNELS, type Channel } from '@atlas/domain';
import {
  MAX_TIMESERIES_POINTS,
  METRIC_KEYS,
  MetricsRangeSchema,
  RANGE_SECONDS,
  TimeseriesQuerySchema,
  defaultResolution,
  type KpiValue,
  type MetricKey,
  type MetricsSummary,
  type Timeseries,
  type TimePoint,
  type TopCity,
} from '@atlas/domain/live-dashboard';
import { HttpResponse, http, type AnyHandler } from 'msw';
import { CITIES, hashInt } from '../db/index.ts';
import { apiRoute, errorResponse } from '../middleware/index.ts';
import { meanOver, metricValueAt } from './series.ts';

/** Share of traffic per channel; fixed so the bars are stable between refetches. */
const CHANNEL_SHARE: Record<Channel, number> = { web: 0.46, mobile: 0.34, email: 0.12, store: 0.08 };

/** A stable weight per city (between 0.5 and 1.5), normalised later. */
const CITY_WEIGHTS = CITIES.map((_, i) => 0.5 + hashInt(i + 101) / 0x1_0000_0000);
const CITY_WEIGHT_SUM = CITY_WEIGHTS.reduce((a, b) => a + b, 0);

/**
 * Builds the summary for a range ending at `now`.
 * @example buildSummary('1h', Date.now()).kpis.matchRate.value // e.g. 72.9
 */
export function buildSummary(range: MetricsSummary['range'], now: number): MetricsSummary {
  const span = RANGE_SECONDS[range] * 1000;
  const kpi = (metric: MetricKey): KpiValue => ({
    value: Math.round(meanOver(metric, now - span, now) * 100) / 100,
    previous: Math.round(meanOver(metric, now - 2 * span, now - span) * 100) / 100,
  });
  // WHY a cast: Object.fromEntries returns Record<string, V>; we built it from the full key list.
  const kpis = Object.fromEntries(METRIC_KEYS.map((m) => [m, kpi(m)])) as Record<MetricKey, KpiValue>;
  const totalEvents = Math.round(kpis.events.value * RANGE_SECONDS[range]);

  // Same cast reason: the entries come from the complete CHANNELS list.
  const byChannel = Object.fromEntries(CHANNELS.map((c) => [c, Math.round(totalEvents * CHANNEL_SHARE[c])])) as Record<
    Channel,
    number
  >;

  // A slow drift per minute so the table moves a little between refetches.
  const minute = Math.floor(now / 60_000);
  const topCities: TopCity[] = CITIES.map((c, i) => {
    const drift = 1 + 0.05 * Math.sin(minute / 7 + i);
    const events = Math.round((totalEvents * (CITY_WEIGHTS[i] ?? 1) * drift) / CITY_WEIGHT_SUM);
    const purchases = Math.round(events * (0.025 + (hashInt(i + 7) % 20) / 1000));
    return {
      city: c.city,
      country: c.country,
      events,
      purchases,
      revenue: purchases * (280 + (hashInt(i + 3) % 240)),
      currency: 'AED',
    };
  })
    .sort((a, b) => b.events - a.events)
    .slice(0, 8);

  return { range, generatedAt: new Date(now).toISOString(), kpis, byChannel, topCities };
}

/**
 * Builds a time series of `count = range / resolution` points ending at the last full step.
 * Returns null when the request would exceed MAX_TIMESERIES_POINTS.
 * @example buildTimeseries('errorRate', '24h', 10, Date.now())?.points.length // 8640
 */
export function buildTimeseries(
  metric: MetricKey,
  range: Timeseries['range'],
  resolution: number,
  now: number,
): Timeseries | null {
  const count = Math.floor(RANGE_SECONDS[range] / resolution);
  if (count > MAX_TIMESERIES_POINTS) return null;
  const step = resolution * 1000;
  // WHY align: points land on whole steps, so refetches line up and cache well.
  const end = Math.floor(now / step) * step;
  const points: TimePoint[] = new Array<TimePoint>(count);
  for (let i = 0; i < count; i++) {
    const t = end - (count - 1 - i) * step;
    points[i] = [t, metricValueAt(metric, t)];
  }
  return { metric, range, resolution, points };
}

export const handlers: AnyHandler[] = [
  http.get(
    '*/api/metrics/summary',
    apiRoute({ permission: 'dashboard:read' }, ({ url }) => {
      const range = MetricsRangeSchema.safeParse(url.searchParams.get('range') ?? '1h');
      if (!range.success) return errorResponse(400, 'bad_request', 'range must be one of 15m, 1h, 24h, 7d');
      return HttpResponse.json(buildSummary(range.data, Date.now()));
    }),
  ),
  http.get(
    '*/api/metrics/timeseries',
    apiRoute({ permission: 'dashboard:read' }, ({ url }) => {
      // PITFALL: `get()` returns null for a missing param; zod's optional() wants undefined.
      const parsed = TimeseriesQuerySchema.safeParse({
        metric: url.searchParams.get('metric') ?? undefined,
        range: url.searchParams.get('range') ?? undefined,
        resolution: url.searchParams.get('resolution') ?? undefined,
      });
      if (!parsed.success) return errorResponse(400, 'bad_request', parsed.error.message);
      const { metric, range } = parsed.data;
      const resolution = parsed.data.resolution ?? defaultResolution(range);
      const series = buildTimeseries(metric, range, resolution, Date.now());
      if (!series) {
        return errorResponse(400, 'too_many_points', `At most ${MAX_TIMESERIES_POINTS} points per request.`);
      }
      return HttpResponse.json(series);
    }),
  ),
];

/**
 * WHAT   The contract of the live dashboard's HTTP API: time ranges, metric names, the
 *        summary response and the time-series response, all as zod schemas.
 * WHY    The mock server builds these responses and the portal parses them. One schema in a
 *        neutral package means the two sides cannot drift apart.
 * TOPIC  Shared contracts; zod 4 (`z.enum`, `z.record` with enum keys, `z.tuple`); `as const` arrays.
 * HOW    - Ranges and metrics are `as const` arrays, so the type and the runtime list are one thing.
 *        - Times on the wire are UTC: epoch milliseconds for chart points and ISO strings for
 *          single timestamps. The browser formats them in the user's zone with `Intl`.
 *        - `RANGE_SECONDS` and `defaultResolution` keep the "how many points" maths in one place.
 * TRADE-OFF  Chart points are `[time, value]` tuples, not objects: about half the bytes for
 *        10,000 points, but less self-describing.
 * SAY IT "The API contract is a zod schema in a shared package; both the server and the client parse with it."
 * SEE    packages/mock-server/src/live-dashboard/handlers.ts, apps/portal/src/features/live-dashboard/api.ts
 */
import { z } from 'zod';
import { ChannelSchema } from '../entities/index.ts';

/** Time ranges the dashboard can show. */
export const METRICS_RANGES = ['15m', '1h', '24h', '7d'] as const;
export const MetricsRangeSchema = z.enum(METRICS_RANGES);
export type MetricsRange = z.infer<typeof MetricsRangeSchema>;

/** Length of each range in seconds. `satisfies` checks every range has a value and keeps literal keys. */
export const RANGE_SECONDS = {
  '15m': 15 * 60,
  '1h': 60 * 60,
  '24h': 24 * 60 * 60,
  '7d': 7 * 24 * 60 * 60,
} as const satisfies Record<MetricsRange, number>;

/** The four KPIs on the dashboard. */
export const METRIC_KEYS = ['events', 'activeProfiles', 'matchRate', 'errorRate'] as const;
export const MetricKeySchema = z.enum(METRIC_KEYS);
export type MetricKey = z.infer<typeof MetricKeySchema>;

/** The server refuses requests that would return more points than this. */
export const MAX_TIMESERIES_POINTS = 20_000;

/**
 * Seconds per point the server uses when the client does not ask for a resolution.
 * WHY these numbers: every range returns between 900 and about 10,000 raw points, which is
 * more than a chart can draw usefully. That is exactly the case LTTB downsampling is for.
 * @example defaultResolution('24h'); // 10 (8,640 points)
 */
export function defaultResolution(range: MetricsRange): number {
  switch (range) {
    case '15m':
    case '1h':
      return 1;
    case '24h':
      return 10;
    case '7d':
      return 60;
  }
}

/** One KPI value and the value of the period before, for the delta arrow. */
export const KpiValueSchema = z.object({
  value: z.number(),
  previous: z.number(),
});
export type KpiValue = z.infer<typeof KpiValueSchema>;

export const TopCitySchema = z.object({
  city: z.string(),
  country: z.string(),
  events: z.number().int().nonnegative(),
  purchases: z.number().int().nonnegative(),
  /** Revenue in `currency`, in whole units. */
  revenue: z.number().nonnegative(),
  currency: z.string(),
});
export type TopCity = z.infer<typeof TopCitySchema>;

/** `GET /api/metrics/summary?range=` */
export const MetricsSummarySchema = z.object({
  range: MetricsRangeSchema,
  /** When the server built this summary (UTC, ISO 8601). */
  generatedAt: z.iso.datetime(),
  // WHY z.record with an enum key: zod 4 makes it exhaustive, so a missing KPI fails parsing.
  kpis: z.record(MetricKeySchema, KpiValueSchema),
  byChannel: z.record(ChannelSchema, z.number().int().nonnegative()),
  topCities: z.array(TopCitySchema),
});
export type MetricsSummary = z.infer<typeof MetricsSummarySchema>;

/** A chart point: `[epoch milliseconds UTC, value]`. */
export const TimePointSchema = z.tuple([z.number(), z.number()]);
export type TimePoint = z.infer<typeof TimePointSchema>;

/** `GET /api/metrics/timeseries?metric=&range=&resolution=` */
export const TimeseriesSchema = z.object({
  metric: MetricKeySchema,
  range: MetricsRangeSchema,
  /** Seconds between two points. */
  resolution: z.number().int().positive(),
  points: z.array(TimePointSchema),
});
export type Timeseries = z.infer<typeof TimeseriesSchema>;

/**
 * Query parameters of the time-series endpoint, parsed from strings.
 * WHY z.coerce: query strings are always text; coerce turns "10" into 10 and still validates.
 */
export const TimeseriesQuerySchema = z.object({
  metric: MetricKeySchema,
  range: MetricsRangeSchema,
  resolution: z.coerce.number().int().min(1).max(3600).optional(),
});
export type TimeseriesQuery = z.infer<typeof TimeseriesQuerySchema>;

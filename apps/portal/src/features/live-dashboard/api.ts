/**
 * WHAT   The dashboard's server-state layer: query keys, query options for the summary and
 *        the time series, and the event-rate setting (shared with the dev panel).
 * WHY    Components should not know URLs or schemas. They ask for "the summary of the last
 *        hour" and get typed data, with caching, cancelling and refetching handled for them.
 * TOPIC  TanStack Query v5: `queryOptions`, key factories, `refetchInterval`,
 *        `placeholderData: keepPreviousData`, `AbortSignal`; Repository pattern.
 * HOW    - Keys go from general to specific: ['live-dashboard', 'summary', { range }].
 *        - The summary refetches every 15 s while the page is visible, so KPI deltas move
 *          without a socket. TanStack Query pauses `refetchInterval` in background tabs.
 *        - `keepPreviousData` keeps the old range on screen while the new one loads, so the
 *          tiles do not flash to skeletons on every range change.
 *        - The event rate is the mock server's dev setting. We reuse the app-level key
 *          `appKeys.devSettings()`, so the dev panel and the slider always agree.
 * TRADE-OFF  Polling the summary is simple and cheap here. A real system might push KPI
 *        updates on the socket; then this would become a cache that the socket updates.
 * SAY IT "Server state goes through query options with a key factory; the socket is only for the live stream."
 * SEE    packages/domain/src/live-dashboard/metrics.ts, packages/mock-server/src/live-dashboard/handlers.ts
 */
import { DevSettingsSchema, type DevSettings } from '@atlas/domain';
import {
  MetricsSummarySchema,
  TimeseriesSchema,
  type MetricKey,
  type MetricsRange,
} from '@atlas/domain/live-dashboard';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import type { HttpClient } from '@/shared/api/http-client.ts';
import { appKeys } from '@/shared/api/query-keys.ts';

export const liveDashboardKeys = {
  all: ['live-dashboard'] as const,
  summaries: () => [...liveDashboardKeys.all, 'summary'] as const,
  summary: (range: MetricsRange) => [...liveDashboardKeys.summaries(), { range }] as const,
  timeseries: (metric: MetricKey, range: MetricsRange) =>
    [...liveDashboardKeys.all, 'timeseries', { metric, range }] as const,
};

/** How often the summary refetches while visible. */
export const SUMMARY_REFRESH_MS = 15_000;

/**
 * Query options for `GET /metrics/summary`.
 * @example const summary = useQuery(summaryQuery(http, '1h'));
 */
export const summaryQuery = (http: HttpClient, range: MetricsRange) =>
  queryOptions({
    queryKey: liveDashboardKeys.summary(range),
    queryFn: ({ signal }) => http.get('/metrics/summary', MetricsSummarySchema, { query: { range }, signal }),
    refetchInterval: SUMMARY_REFRESH_MS,
    staleTime: SUMMARY_REFRESH_MS,
    placeholderData: keepPreviousData,
  });

/**
 * Query options for `GET /metrics/timeseries` at the server's default resolution.
 * WHY no resolution param: the server picks one that returns 900-10,080 points; the client
 * downsamples with LTTB for the chart width. That is the "points in vs points drawn" demo.
 * @example const series = useQuery(timeseriesQuery(http, 'errorRate', '24h'));
 */
export const timeseriesQuery = (http: HttpClient, metric: MetricKey, range: MetricsRange) =>
  queryOptions({
    queryKey: liveDashboardKeys.timeseries(metric, range),
    queryFn: ({ signal }) => http.get('/metrics/timeseries', TimeseriesSchema, { query: { metric, range }, signal }),
    // History changes slowly; one minute is fresh enough and saves big payloads.
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

/**
 * The mock server's dev settings (we read `eventRate`). Same key as the dev panel.
 * @example const settings = useQuery(devSettingsQuery(http));
 */
export const devSettingsQuery = (http: HttpClient) =>
  queryOptions({
    queryKey: appKeys.devSettings(),
    queryFn: ({ signal }) => http.get('/dev/settings', DevSettingsSchema, { signal }),
  });

/**
 * Writes a dev setting and returns the server's full settings.
 * @example await updateDevSettings(http, { eventRate: 200 });
 */
export function updateDevSettings(http: HttpClient, patch: Partial<DevSettings>): Promise<DevSettings> {
  return http.put('/dev/settings', patch, DevSettingsSchema);
}

const DisconnectResultSchema = z.object({ closed: z.number().int() });

/**
 * Asks the mock server to drop every live connection (to watch the reconnect).
 * @example await simulateDisconnect(http);
 */
export async function simulateDisconnect(http: HttpClient): Promise<number> {
  const result = await http.post('/dev/disconnect', {}, DisconnectResultSchema);
  return result.closed;
}

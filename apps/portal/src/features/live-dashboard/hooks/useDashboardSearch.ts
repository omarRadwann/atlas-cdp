/**
 * WHAT   `useDashboardSearch`: the dashboard's URL state (time range, history metric, naive
 *        mode) read from and written to the query string.
 * WHY    "Show me the 7-day error rate in naive mode" should be a link someone can share,
 *        survive a refresh and work with the back button. That makes it URL state.
 * TOPIC  URL state with React Router `useSearchParams`; parsing untrusted input with zod.
 * HOW    Each param is parsed with a schema and falls back to a default when missing or
 *        wrong (`?range=2y` shows the default, it does not crash). Setters write with
 *        `replace: true`, so moving the range does not fill the history with entries.
 *        Defaults are removed from the URL to keep links short.
 * TRADE-OFF  URL state is a string; every read parses it. For three small params that cost is
 *        nothing. High-frequency state (the event stream) never goes in the URL.
 * SAY IT "Shareable view settings live in the URL; parse them like any other untrusted input."
 * SEE    apps/portal/src/features/live-dashboard/routes/LiveDashboardRoute.tsx, learn/state/url-state
 */
import { MetricKeySchema, MetricsRangeSchema, type MetricKey, type MetricsRange } from '@atlas/domain/live-dashboard';
import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

export const DEFAULT_RANGE: MetricsRange = '1h';
export const DEFAULT_METRIC: MetricKey = 'events';

export interface DashboardSearch {
  readonly range: MetricsRange;
  readonly metric: MetricKey;
  readonly naive: boolean;
  readonly setRange: (range: MetricsRange) => void;
  readonly setMetric: (metric: MetricKey) => void;
  readonly setNaive: (naive: boolean) => void;
}

/**
 * Reads and writes `?range=&metric=&naive=1`.
 * @example const { range, setRange } = useDashboardSearch();
 */
export function useDashboardSearch(): DashboardSearch {
  const [params, setParams] = useSearchParams();
  const range = MetricsRangeSchema.catch(DEFAULT_RANGE).parse(params.get('range') ?? DEFAULT_RANGE);
  const metric = MetricKeySchema.catch(DEFAULT_METRIC).parse(params.get('metric') ?? DEFAULT_METRIC);
  const naive = params.get('naive') === '1';

  const write = useCallback(
    (key: string, value: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value === null) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // WHY stable setters: children receive them as props and may use them in effects.
  const setRange = useCallback(
    (next: MetricsRange) => {
      write('range', next === DEFAULT_RANGE ? null : next);
    },
    [write],
  );
  const setMetric = useCallback(
    (next: MetricKey) => {
      write('metric', next === DEFAULT_METRIC ? null : next);
    },
    [write],
  );
  const setNaive = useCallback(
    (next: boolean) => {
      write('naive', next ? '1' : null);
    },
    [write],
  );

  return { range, metric, naive, setRange, setMetric, setNaive };
}

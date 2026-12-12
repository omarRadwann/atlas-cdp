/**
 * WHAT   `summarizeActivity`: turns a list of customer events into the small numbers the
 *        Customer 360 charts draw (events per week, events per channel, purchases).
 * WHY    The charts need a summary of ALL events, while the timeline loads events page by page.
 *        Summing on the server means the browser does not download every event just to count it.
 * TOPIC  Pure functions (easy to test); bucketing time series; derived data.
 * HOW    The window ends at the newest event (the mock data has fixed dates, so "today" would
 *        leave empty charts). Each event falls into a week bucket counted back from that end.
 *        Events older than the window are counted in totals but not in the weekly series.
 * TRADE-OFF  Weeks are fixed 7-day blocks in UTC, not calendar weeks in the user's zone. That is
 *        simpler and stable across time zones, but a "week" may not start on the user's Monday.
 * SAY IT "Aggregate where the data is; ship the summary, not the rows."
 * SEE    packages/mock-server/src/customers/handlers.ts, apps/portal/src/features/customers/components/customer360/ActivityCharts.tsx
 */
import { CHANNELS, type Channel, type CustomerEvent } from '../entities/customer.ts';
import type { CustomerActivity } from './list-query.ts';

const WEEK_MS = 7 * 86_400_000;

/**
 * Summarises events into weekly counts, channel counts and purchase totals.
 * @example
 * const activity = summarizeActivity(events, 12);
 * activity.weekly.length; // 12
 */
export function summarizeActivity(events: readonly CustomerEvent[], weeks = 16): CustomerActivity {
  const byChannel = Object.fromEntries(CHANNELS.map((channel) => [channel, 0])) as Record<Channel, number>;
  const weekly: number[] = Array.from({ length: weeks }, () => 0);
  let purchaseCount = 0;
  let purchaseTotal = 0;

  // WHY reduce instead of Math.max(...): spreading a very long array can overflow the call stack.
  const end = events.reduce((max, event) => Math.max(max, Date.parse(event.occurredAt)), Number.NEGATIVE_INFINITY);

  for (const event of events) {
    byChannel[event.channel] += 1;
    if (event.type === 'purchase') {
      purchaseCount += 1;
      const amount = event.properties.amount;
      if (typeof amount === 'number') purchaseTotal += amount;
    }
    const weeksAgo = Math.floor((end - Date.parse(event.occurredAt)) / WEEK_MS);
    const bucket = weeks - 1 - weeksAgo;
    // PITFALL: without this range check, old events write to negative indexes and vanish silently.
    if (bucket >= 0 && bucket < weeks) weekly[bucket] = (weekly[bucket] ?? 0) + 1;
  }

  return {
    eventCount: events.length,
    purchaseCount,
    purchaseTotal,
    weekly,
    weekEndingAt: Number.isFinite(end) ? new Date(end).toISOString() : null,
    byChannel,
  };
}

/**
 * WHAT   Deterministic metric generators for the dashboard's history: events per second,
 *        active profiles, match rate and error rate at any moment in time.
 * WHY    The history chart and KPI tiles need realistic numbers for any range (15 minutes to
 *        7 days) without storing millions of rows. A pure function of time gives the same value
 *        for the same second on every request, so a refetch does not reshuffle the chart.
 * TOPIC  Mock data design: generate by index (here: by time) instead of storing; seeded noise.
 * HOW    value(t) = base x daily wave x short wave + small noise. The noise comes from
 *        `hashInt(second)`, so it is random-looking but stable. The error rate has rare spikes,
 *        which makes a good test for LTTB (a peak must survive downsampling).
 *        All maths is in UTC epoch seconds; the browser does the time-zone work.
 * TRADE-OFF  Sine waves look less messy than real traffic. They are honest about being mock
 *        data, and the dashboard says so in the shell badge.
 * SAY IT "Mock history is a pure function of time, so any range is cheap and stable."
 * SEE    packages/mock-server/src/live-dashboard/handlers.ts, packages/domain/src/live-dashboard/metrics.ts
 */
import type { MetricKey } from '@atlas/domain/live-dashboard';
import { hashInt } from '../db/index.ts';

const DAY = 24 * 60 * 60;
const TWO_PI = Math.PI * 2;

/** Stable noise in [-1, 1) for a second and a metric. */
function noise(second: number, salt: number): number {
  return (hashInt(second * 7 + salt) / 0x1_0000_0000) * 2 - 1;
}

/** A smooth daily wave in [-1, 1], lowest at 03:00 UTC, highest at 15:00 UTC. */
function daily(second: number): number {
  return Math.sin(TWO_PI * ((second % DAY) / DAY) - Math.PI / 2 - (TWO_PI * 3) / 24);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * The value of `metric` at time `ms` (epoch milliseconds, UTC).
 * @example metricValueAt('matchRate', Date.now()); // e.g. 73.41 (percent)
 */
export function metricValueAt(metric: MetricKey, ms: number): number {
  const s = Math.floor(ms / 1000);
  const short = Math.sin((TWO_PI * s) / 900); // a 15-minute wave
  switch (metric) {
    case 'events':
      return round2(Math.max(0, 20 * (1 + 0.35 * daily(s)) * (1 + 0.08 * short) * (1 + 0.15 * noise(s, 1))));
    case 'activeProfiles':
      return Math.round(4200 + 1500 * daily(s) + 120 * short + 80 * noise(s, 2));
    case 'matchRate':
      return round2(72 + 4 * daily(s) + 0.8 * short + 0.6 * noise(s, 3));
    case 'errorRate': {
      // Rare spikes: about 1 second in 500 jumps by 3-6 points.
      const spike = noise(s, 5) > 0.996 ? 3 + 3 * Math.abs(noise(s, 6)) : 0;
      return round2(Math.max(0, 0.8 + 0.3 * daily(s) + 0.1 * noise(s, 4) + spike));
    }
  }
}

/**
 * The mean of `metric` over `[fromMs, toMs)`, from `samples` evenly spaced points.
 * WHY sample instead of summing every second: 7 days is 604,800 seconds; 120 samples are
 * enough for a KPI tile and keep the mock fast.
 * @example meanOver('events', now - 3_600_000, now); // average events/s over the last hour
 */
export function meanOver(metric: MetricKey, fromMs: number, toMs: number, samples = 120): number {
  const step = (toMs - fromMs) / samples;
  let sum = 0;
  for (let i = 0; i < samples; i++) sum += metricValueAt(metric, fromMs + i * step);
  return sum / samples;
}

/**
 * WHAT   Unit tests for the live-dashboard domain: LTTB downsampling, per-second buckets on a
 *        ring buffer, percent change and the API schemas.
 * WHY    These are the pure parts the charts trust. If LTTB drops a peak or the window is off
 *        by one second, the chart lies quietly; only tests notice.
 * TOPIC  Unit testing pure functions; property-style checks (invariants over generated data).
 */
import { describe, expect, it } from 'vitest';
import { lttb, type XY } from './lttb.ts';
import { EventsSnapshotSchema, emptyChannelCounts, percentChange } from './live-events.ts';
import { MetricsSummarySchema, RANGE_SECONDS, TimeseriesQuerySchema, defaultResolution } from './metrics.ts';
import { SecondBuckets, secondOf } from './second-buckets.ts';

function sine(n: number): XY[] {
  return Array.from({ length: n }, (_, i): XY => [i * 1000, Math.sin(i / 50) * 100]);
}

describe('lttb', () => {
  it('returns the same array when the input is already small enough', () => {
    const points = sine(10);
    expect(lttb(points, 10)).toBe(points);
    expect(lttb(points, 50)).toBe(points);
    expect(lttb(points, 2)).toBe(points);
  });

  it('returns exactly `threshold` points, keeps first and last, and keeps x order', () => {
    const points = sine(10_080);
    const out = lttb(points, 500);
    expect(out).toHaveLength(500);
    expect(out[0]).toBe(points[0]);
    expect(out[out.length - 1]).toBe(points[points.length - 1]);
    for (let i = 1; i < out.length; i++) {
      const prev = out[i - 1];
      const cur = out[i];
      if (!prev || !cur) throw new Error('missing point');
      expect(cur[0]).toBeGreaterThan(prev[0]);
    }
    // Every output point is one of the input points (LTTB selects, it never invents).
    const inputs = new Set(points);
    expect(out.every((p) => inputs.has(p))).toBe(true);
  });

  it('keeps a single spike that "every nth point" sampling would miss', () => {
    const points: XY[] = Array.from({ length: 1000 }, (_, i): XY => [i, 0]);
    points[503] = [503, 999];
    const out = lttb(points, 50);
    expect(out.some(([, y]) => y === 999)).toBe(true);
    const everyTwentieth = points.filter((_, i) => i % 20 === 0);
    expect(everyTwentieth.some(([, y]) => y === 999)).toBe(false);
  });
});

describe('SecondBuckets (ring buffer integration)', () => {
  const t0 = Date.UTC(2026, 11, 1, 10, 0, 0);

  it('counts events per second and zero-fills the window', () => {
    const b = new SecondBuckets(120);
    b.add(t0 + 100);
    b.add(t0 + 900);
    b.add(t0 + 2_500);
    const w = b.window(t0 + 2_999, 4);
    expect(w).toEqual([
      [t0 - 1000, 0],
      [t0, 2],
      [t0 + 1000, 0],
      [t0 + 2000, 1],
    ]);
  });

  it('accepts a late event for a second still in the ring and counts very old ones as late', () => {
    const b = new SecondBuckets(3);
    b.add(t0);
    b.add(t0 + 1000);
    b.add(t0 + 2000);
    b.add(t0 + 1500); // late, same second as t0+1000
    expect(b.window(t0 + 2000, 3).map(([, c]) => c)).toEqual([1, 2, 1]);
    b.add(t0 + 3000); // ring is full: the t0 bucket is dropped
    b.add(t0 + 10); // its second is gone
    expect(b.late).toBe(1);
    expect(b.window(t0 + 3000, 4).map(([, c]) => c)).toEqual([0, 2, 1, 1]);
  });

  it('counts out-of-order events, even for a second that had no bucket yet', () => {
    const b = new SecondBuckets(10);
    b.add(t0 + 3000);
    b.add(t0);
    b.add(t0 + 1000);
    expect(b.window(t0 + 3000, 4).map(([, c]) => c)).toEqual([1, 1, 0, 1]);
    expect(b.late).toBe(0);
  });

  it('slides: memory stays fixed at `capacity` buckets however long it runs', () => {
    const b = new SecondBuckets(60);
    for (let s = 0; s < 10_000; s++) b.add(t0 + s * 1000, 5);
    const now = t0 + 9_999 * 1000;
    const w = b.window(now, 60);
    expect(w).toHaveLength(60);
    expect(w.every(([, c]) => c === 5)).toBe(true);
    // Rate over the 10 full seconds before "now" (the current second is excluded).
    expect(b.ratePerSecond(now, 10)).toBe(5);
    expect(b.ratePerSecond(now, 10, 10)).toBe(5);
  });

  it('bumps version on change and clears', () => {
    const b = new SecondBuckets(10);
    const v = b.version;
    b.add(t0);
    expect(b.version).toBeGreaterThan(v);
    b.clear();
    expect(b.window(t0, 1)).toEqual([[t0, 0]]);
    expect(secondOf(t0 + 999)).toBe(t0);
  });
});

describe('percentChange and channel counts', () => {
  it('computes a fraction and refuses a zero base', () => {
    expect(percentChange(110, 100)).toBeCloseTo(0.1);
    expect(percentChange(90, 100)).toBeCloseTo(-0.1);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(Number.NaN, 1)).toBeNull();
  });

  it('starts every channel at zero', () => {
    expect(emptyChannelCounts()).toEqual({ web: 0, mobile: 0, email: 0, store: 0 });
  });
});

describe('schemas', () => {
  it('parses query strings with coercion and rejects unknown ranges', () => {
    expect(TimeseriesQuerySchema.parse({ metric: 'events', range: '24h', resolution: '10' })).toEqual({
      metric: 'events',
      range: '24h',
      resolution: 10,
    });
    expect(TimeseriesQuerySchema.safeParse({ metric: 'events', range: '2y' }).success).toBe(false);
  });

  it('keeps every default range within the point limit', () => {
    for (const range of ['15m', '1h', '24h', '7d'] as const) {
      expect(RANGE_SECONDS[range] / defaultResolution(range)).toBeLessThanOrEqual(20_000);
    }
  });

  it('requires every KPI in a summary (exhaustive enum record)', () => {
    const base = {
      range: '1h',
      generatedAt: new Date(0).toISOString(),
      byChannel: { web: 1, mobile: 1, email: 1, store: 1 },
      topCities: [],
    };
    const kpi = { value: 1, previous: 1 };
    expect(
      MetricsSummarySchema.safeParse({
        ...base,
        kpis: { events: kpi, activeProfiles: kpi, matchRate: kpi, errorRate: kpi },
      }).success,
    ).toBe(true);
    expect(MetricsSummarySchema.safeParse({ ...base, kpis: { events: kpi } }).success).toBe(false);
  });

  it('accepts a snapshot with missing channels', () => {
    const parsed = EventsSnapshotSchema.parse({ totalEvents: 0, byChannel: {}, byType: {}, recent: [] });
    expect(parsed.totalEvents).toBe(0);
  });
});

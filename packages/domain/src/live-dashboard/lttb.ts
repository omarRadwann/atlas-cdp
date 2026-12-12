/**
 * WHAT   Largest-Triangle-Three-Buckets (LTTB): reduces a long line series to N points that
 *        still look like the original.
 * WHY    A week of per-minute data is 10,080 points, but a chart 600 pixels wide cannot show
 *        more than about 600. Drawing all of them costs time and shows nothing extra.
 *        Naive "take every 10th point" drops the peaks; LTTB keeps them.
 * TOPIC  Algorithms for data visualisation; downsampling; pure functions.
 * HOW    Keep the first and last points. Split the rest into `threshold - 2` equal buckets.
 *        Walk the buckets left to right. In each bucket pick the point that makes the
 *        largest triangle with (a) the point picked in the previous bucket and (b) the
 *        average point of the next bucket. A big triangle means "this point changes the shape".
 *        Time: O(n). Memory: O(threshold).
 * TRADE-OFF  LTTB keeps the visual shape, not statistics: averages and sums of the output are
 *        not those of the input. For "total per hour" use aggregation, not LTTB.
 *        Min/max per bucket (M4) is the alternative when every spike must survive.
 * SAY IT "LTTB keeps the points that form the biggest triangles, so peaks survive while 10,000 points become 500."
 * SEE    apps/portal/src/features/live-dashboard/components/HistoryChart.tsx, learn/performance/canvas-svg-dom
 */

/** A point as `[x, y]`; x must grow from left to right (e.g. time). */
export type XY = readonly [number, number];

/**
 * Downsamples `points` to at most `threshold` points with LTTB.
 * Returns the input unchanged (same array) if it is already small enough or threshold < 3.
 * @example
 * const drawn = lttb(points, 500); // 10,080 points in, 500 out; first and last kept
 */
export function lttb<P extends XY>(points: readonly P[], threshold: number): readonly P[] {
  const n = points.length;
  // WHY < 3: with fewer than 3 output points there is no middle bucket to choose from.
  if (threshold >= n || threshold < 3) return points;

  const first = points[0];
  const last = points[n - 1];
  // noUncheckedIndexedAccess: the compiler cannot know n > 0 here, so we check once.
  if (first === undefined || last === undefined) return points;

  const sampled: P[] = [first];
  // Width of each middle bucket. The first and last points are their own buckets.
  const every = (n - 2) / (threshold - 2);
  let a = 0; // index of the point picked in the previous bucket

  for (let i = 0; i < threshold - 2; i++) {
    // Average point of the NEXT bucket (the third corner of the triangle).
    const nextStart = Math.floor((i + 1) * every) + 1;
    const nextEnd = Math.min(Math.floor((i + 2) * every) + 1, n);
    let avgX = 0;
    let avgY = 0;
    for (let j = nextStart; j < nextEnd; j++) {
      const p = points[j];
      if (p === undefined) continue;
      avgX += p[0];
      avgY += p[1];
    }
    const nextLength = Math.max(1, nextEnd - nextStart);
    avgX /= nextLength;
    avgY /= nextLength;

    // Current bucket: pick the point with the largest triangle area.
    const start = Math.floor(i * every) + 1;
    const end = Math.floor((i + 1) * every) + 1;
    const pa = points[a];
    if (pa === undefined) break;
    let maxArea = -1;
    let picked = start;
    for (let j = start; j < end; j++) {
      const p = points[j];
      if (p === undefined) continue;
      // Twice the triangle area (the 1/2 does not change which one is biggest).
      const area = Math.abs((pa[0] - avgX) * (p[1] - pa[1]) - (pa[0] - p[0]) * (avgY - pa[1]));
      if (area > maxArea) {
        maxArea = area;
        picked = j;
      }
    }
    const chosen = points[picked];
    if (chosen !== undefined) sampled.push(chosen);
    a = picked;
  }

  sampled.push(last);
  return sampled;
}

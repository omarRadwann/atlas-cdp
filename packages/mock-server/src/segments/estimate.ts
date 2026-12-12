/**
 * WHAT   `estimateAudience`: counts how many customers match a rule tree, from a sample.
 * WHY    The builder shows a live "about N customers" number. Checking all 100,000 generated
 *        customers (and their events) on every keystroke would freeze the mock server.
 * TOPIC  Sampling and estimation; lazy data; honest labels for estimated numbers.
 * HOW    Scan an evenly spaced sample (every 50th customer = 2,000 customers), run the same
 *        `evaluateSegment` the domain tests cover, then scale the hit rate up to the total.
 *        Events are generated only when a rule asks for them (lazy `getEvents`).
 *        The response says how many were scanned, so the UI can call it an estimate.
 * TRADE-OFF  A sample can miss very small audiences (fewer than ~1 in 2,000). An exact count
 *        needs an index on the server; that is what a real CDP would build.
 * SAY IT "We estimate from an even sample and say so, instead of pretending the number is exact."
 * SEE    packages/domain/src/segments/evaluate.ts, packages/mock-server/src/segments/handlers.ts
 */
import { evaluateSegment, type Estimate, type SampleCustomer, type SegmentGroup } from '@atlas/domain/segments';
import { CUSTOMER_COUNT, getCustomer, getCustomerEvents } from '../db/customers.ts';
import { REFERENCE_DATE } from '../db/seed.ts';

/** How many customers one estimate looks at. */
export const SCAN_SIZE = 2_000;
const STRIDE = Math.floor(CUSTOMER_COUNT / SCAN_SIZE);

/**
 * Estimates the audience of a rule tree and returns up to `sampleLimit` matching customers.
 * @example estimateAudience(root, 20).count
 */
export function estimateAudience(root: SegmentGroup, sampleLimit: number): Estimate {
  let matched = 0;
  const sample: SampleCustomer[] = [];
  for (let i = 0; i < SCAN_SIZE; i++) {
    const customer = getCustomer(i * STRIDE);
    if (!customer) continue;
    // The seeded data is relative to REFERENCE_DATE, so "now" is that day, not the real clock.
    const hit = evaluateSegment(root, customer, {
      now: REFERENCE_DATE,
      getEvents: () => getCustomerEvents(customer.id),
    });
    if (!hit) continue;
    matched += 1;
    if (sample.length < sampleLimit) {
      sample.push({
        id: customer.id,
        firstName: customer.firstName,
        lastName: customer.lastName,
        city: customer.city,
        tier: customer.tier,
        lifetimeValue: customer.lifetimeValue,
      });
    }
  }
  return {
    count: Math.round((matched / SCAN_SIZE) * CUSTOMER_COUNT),
    total: CUSTOMER_COUNT,
    scanned: SCAN_SIZE,
    matchedInScan: matched,
    sample,
  };
}

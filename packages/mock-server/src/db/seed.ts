/**
 * WHAT   Seeded random helpers and the fixed word lists used to invent data.
 * WHY    Mock data must be the same on every load and in every test, or screenshots, tests
 *        and lessons would disagree. A fixed seed makes "random" data repeatable.
 * TOPIC  Deterministic test data; seeded pseudo-random numbers.
 * HOW    `rngFor(seed)` returns a faker instance seeded with that number. Seeding from a record's
 *        index means record #42 is always the same, without storing any records.
 *        Only the small `base` locale is loaded, so the browser bundle stays small.
 * TRADE-OFF  Re-seeding per record costs a little CPU on every read; storing 100,000 objects
 *        would cost tens of megabytes of memory instead.
 * SAY IT "Seed by index and you get a huge, stable data set with no memory cost."
 * SEE    packages/mock-server/src/db/customers.ts
 */
import { Faker, base } from '@faker-js/faker';

const faker = new Faker({ locale: [base] });

/** A base seed so all data sets can be shifted together. */
export const BASE_SEED = 20261201;

/** All generated dates are relative to this fixed day, so data does not change over time. */
export const REFERENCE_DATE = new Date('2026-12-01T00:00:00.000Z');

/**
 * Returns the shared faker instance re-seeded with `seed`.
 * WHY one instance: creating a Faker object is far more expensive than re-seeding it.
 * PITFALL: do not keep the result across awaits; the next call re-seeds the same instance.
 * @example
 * const rng = rngFor(42);
 * rng.number.int({ min: 1, max: 6 });
 */
export function rngFor(seed: number): Faker {
  faker.seed(BASE_SEED + seed);
  return faker;
}

/** A cheap, stable hash of an integer (for picking values without seeding faker). @example hashInt(7) */
export function hashInt(n: number): number {
  let h = n ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Invented-name lists. Common given names; no real people or companies. */
export const FIRST_NAMES = [
  'Aisha',
  'Omar',
  'Fatima',
  'Yousef',
  'Mariam',
  'Khalid',
  'Noura',
  'Hamad',
  'Layla',
  'Saeed',
  'Huda',
  'Rashid',
  'Salma',
  'Faisal',
  'Reem',
  'Tariq',
  'Dana',
  'Majid',
  'Hessa',
  'Zayed',
  'Priya',
  'Arjun',
  'Maria',
  'James',
  'Sofia',
  'Daniel',
  'Leila',
  'Karim',
  'Nadia',
  'Samir',
] as const;

export const LAST_NAMES = [
  'Al Amiri',
  'Al Hashimi',
  'Al Mansoori',
  'Al Qasimi',
  'Al Zahrani',
  'Al Harbi',
  'Al Kaabi',
  'Haddad',
  'Khoury',
  'Nasser',
  'Saleh',
  'Rahman',
  'Farouk',
  'Mahmoud',
  'Aziz',
  'Menon',
  'Pereira',
  'Santos',
  'Fernandes',
  'Hughes',
] as const;

/** Real city names are fine; the people and brands in them are invented. */
export const CITIES = [
  { city: 'Dubai', country: 'AE' },
  { city: 'Abu Dhabi', country: 'AE' },
  { city: 'Sharjah', country: 'AE' },
  { city: 'Riyadh', country: 'SA' },
  { city: 'Jeddah', country: 'SA' },
  { city: 'Dammam', country: 'SA' },
  { city: 'Doha', country: 'QA' },
  { city: 'Kuwait City', country: 'KW' },
  { city: 'Manama', country: 'BH' },
  { city: 'Muscat', country: 'OM' },
] as const;

/** Reserved test domains (RFC 2606 style), so no real mailbox can be hit. */
export const EMAIL_DOMAINS = ['mail.test', 'inbox.example', 'post.example'] as const;

export const TAGS = ['vip', 'new', 'churn-risk', 'newsletter', 'app-user', 'high-value', 'promo'] as const;

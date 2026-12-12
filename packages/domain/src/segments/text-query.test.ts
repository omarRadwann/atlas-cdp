/**
 * WHAT   Tests for the two "printing" visitors: `segmentToText` (en/ar) and `segmentToQuery` (SQL).
 * TOPIC  Testing visitors: same tree, different outputs; SQL injection safety.
 */
import { describe, expect, it } from 'vitest';
import { segmentToQuery } from './query.ts';
import { cond, group } from './test-fixtures.ts';
import { segmentToText } from './text.ts';

const city = cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai', 'Doha'] }, 'a');
const ltv = cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'gte', value: 1500 }, 'b');
const bought = cond(
  { fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 2, withinDays: 30 },
  'c',
);
const tree = group('and', [city, group('or', [ltv, bought], 'inner')], 'root');

describe('segmentToText', () => {
  it('writes English with parentheses only for nested groups', () => {
    expect(segmentToText(tree, 'en')).toBe(
      'City is any of Dubai, Doha and (Lifetime value (AED) is at least 1,500 or Made a purchase at least 2 times in the last 30 days)',
    );
  });

  it('writes Arabic labels and joins', () => {
    const text = segmentToText(tree, 'ar');
    expect(text).toContain('المدينة');
    expect(text).toContain('دبي، الدوحة');
    expect(text).toContain(' أو ');
  });

  it('describes NOT and empty groups', () => {
    expect(segmentToText(group('and', [city, ltv], 'r', true), 'en')).toMatch(/^not \(City .* and Lifetime/);
    expect(segmentToText(group('and', []), 'en')).toBe('(no rules)');
  });

  it('uses "has any of" for multi-value fields', () => {
    const tags = cond({ fieldType: 'enum', field: 'tags', operator: 'in', value: ['vip'] });
    expect(segmentToText(group('and', [tags]), 'en')).toBe('Tags has any of VIP');
  });
});

describe('segmentToQuery', () => {
  it('builds numbered placeholders in order', () => {
    const query = segmentToQuery(tree);
    expect(query.sql).toBe(
      'c.city = ANY($1) AND (c.lifetime_value >= $2 OR (SELECT COUNT(*) FROM events e WHERE e.customer_id = c.id ' +
        'AND e.type = $3 AND e.occurred_at >= NOW() - make_interval(days => $4)) >= $5)',
    );
    expect(query.params).toEqual([['Dubai', 'Doha'], 1500, 'purchase', 30, 2]);
  });

  it('never puts user text into the SQL string', () => {
    const evil = cond({
      fieldType: 'string',
      field: 'firstName',
      operator: 'contains',
      value: "x'; DROP TABLE c; --%",
    });
    const query = segmentToQuery(group('and', [evil]));
    expect(query.sql).toBe('c.first_name ILIKE $1');
    expect(query.params).toEqual(["%x'; DROP TABLE c; --\\%%"]);
  });

  it('handles NOT, empty groups, booleans and multi-value fields', () => {
    const consent = cond({ fieldType: 'boolean', field: 'consent.email', operator: 'isTrue', value: null });
    const tags = cond({ fieldType: 'enum', field: 'tags', operator: 'notIn', value: ['promo'] });
    expect(segmentToQuery(group('or', [consent, tags], 'r', true)).sql).toBe(
      'NOT (c.consent_email = TRUE OR NOT (c.tags && $1))',
    );
    expect(segmentToQuery(group('or', [])).sql).toBe('FALSE');
  });
});

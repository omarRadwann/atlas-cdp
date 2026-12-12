/**
 * WHAT   Exhaustive unit tests for `evaluateSegment`: every operator of every field type,
 *        groups (AND / OR / NOT / empty) and event windows.
 * TOPIC  Testing: table-driven tests with `it.each`; pure functions are cheap to test fully.
 * HOW    One table row per (condition, expected result) against a fixed customer and NOW.
 */
import { describe, expect, it, vi } from 'vitest';
import { evaluateSegment, readCustomerField } from './evaluate.ts';
import { cond, group, makeCustomer, makeEvent, NOW } from './test-fixtures.ts';
import type { SegmentCondition } from './types.ts';

const customer = makeCustomer();
const events = [
  makeEvent('purchase', 2, 1),
  makeEvent('purchase', 10, 2),
  makeEvent('purchase', 45, 3),
  makeEvent('app_open', 1, 4),
];
const run = (condition: SegmentCondition) =>
  evaluateSegment(group('and', [condition]), customer, { now: NOW, getEvents: () => events });

describe('evaluateSegment: string fields', () => {
  it.each<[SegmentCondition, boolean]>([
    [cond({ fieldType: 'string', field: 'firstName', operator: 'equals', value: 'layla' }), true],
    [cond({ fieldType: 'string', field: 'firstName', operator: 'equals', value: 'Omar' }), false],
    [cond({ fieldType: 'string', field: 'firstName', operator: 'notEquals', value: 'Omar' }), true],
    [cond({ fieldType: 'string', field: 'email', operator: 'contains', value: 'MAIL.test' }), true],
    [cond({ fieldType: 'string', field: 'lastName', operator: 'startsWith', value: 'Had' }), true],
    [cond({ fieldType: 'string', field: 'lastName', operator: 'startsWith', value: 'dad' }), false],
    [cond({ fieldType: 'string', field: 'email', operator: 'isSet', value: null }), true],
    [cond({ fieldType: 'string', field: 'email', operator: 'isNotSet', value: null }), false],
  ])('%#: %o -> %s', (condition, expected) => {
    expect(run(condition)).toBe(expected);
  });
});

describe('evaluateSegment: number fields', () => {
  it.each<[SegmentCondition, boolean]>([
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'eq', value: 1200 }), true],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'neq', value: 1200 }), false],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'gt', value: 1200 }), false],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'gte', value: 1200 }), true],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'lt', value: 1201 }), true],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'lte', value: 1199 }), false],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'between', value: [1000, 1200] }), true],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'between', value: [1201, 5000] }), false],
  ])('%#: %o -> %s', (condition, expected) => {
    expect(run(condition)).toBe(expected);
  });
});

describe('evaluateSegment: date fields (whole UTC days)', () => {
  it.each<[SegmentCondition, boolean]>([
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'before', value: '2025-06-16' }), true],
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'before', value: '2025-06-15' }), false],
    // "after June 15" starts on June 16, so a customer created ON June 15 does not match.
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'after', value: '2025-06-15' }), false],
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'after', value: '2025-06-14' }), true],
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'between', value: ['2025-06-15', '2025-06-15'] }), true],
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'between', value: ['2025-07-01', '2025-08-01'] }), false],
    [cond({ fieldType: 'date', field: 'lastSeenAt', operator: 'inLastDays', value: 7 }), true],
    [cond({ fieldType: 'date', field: 'lastSeenAt', operator: 'inLastDays', value: 5 }), false],
    [cond({ fieldType: 'date', field: 'lastSeenAt', operator: 'notInLastDays', value: 5 }), true],
    [cond({ fieldType: 'date', field: 'lastSeenAt', operator: 'notInLastDays', value: 30 }), false],
  ])('%#: %o -> %s', (condition, expected) => {
    expect(run(condition)).toBe(expected);
  });
});

describe('evaluateSegment: enum and boolean fields', () => {
  it.each<[SegmentCondition, boolean]>([
    [cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Doha', 'Dubai'] }), true],
    [cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Doha'] }), false],
    [cond({ fieldType: 'enum', field: 'city', operator: 'notIn', value: ['Doha'] }), true],
    [cond({ fieldType: 'enum', field: 'tier', operator: 'notIn', value: ['gold'] }), false],
    // Multi-value field: "in" means "has any of".
    [cond({ fieldType: 'enum', field: 'tags', operator: 'in', value: ['promo', 'vip'] }), true],
    [cond({ fieldType: 'enum', field: 'tags', operator: 'notIn', value: ['vip'] }), false],
    [cond({ fieldType: 'boolean', field: 'consent.email', operator: 'isTrue', value: null }), true],
    [cond({ fieldType: 'boolean', field: 'consent.sms', operator: 'isTrue', value: null }), false],
    [cond({ fieldType: 'boolean', field: 'consent.sms', operator: 'isFalse', value: null }), true],
  ])('%#: %o -> %s', (condition, expected) => {
    expect(run(condition)).toBe(expected);
  });
});

describe('evaluateSegment: event fields count events in a window', () => {
  it.each<[SegmentCondition, boolean]>([
    [cond({ fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 2, withinDays: 30 }), true],
    [cond({ fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 3, withinDays: 30 }), false],
    [cond({ fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 3, withinDays: 60 }), true],
    [cond({ fieldType: 'event', field: 'event.purchase', operator: 'exactly', value: 1, withinDays: 7 }), true],
    [cond({ fieldType: 'event', field: 'event.purchase', operator: 'atMost', value: 0, withinDays: 1 }), true],
    [cond({ fieldType: 'event', field: 'event.sign_up', operator: 'atLeast', value: 1, withinDays: 365 }), false],
  ])('%#: %o -> %s', (condition, expected) => {
    expect(run(condition)).toBe(expected);
  });

  it('loads events lazily and at most once', () => {
    const getEvents = vi.fn(() => events);
    const noEvents = group('and', [cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] })]);
    evaluateSegment(noEvents, customer, { now: NOW, getEvents });
    expect(getEvents).not.toHaveBeenCalled();

    const twoEventRules = group('and', [
      cond({ fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 1, withinDays: 30 }, 'a'),
      cond({ fieldType: 'event', field: 'event.app_open', operator: 'atLeast', value: 1, withinDays: 30 }, 'b'),
    ]);
    expect(evaluateSegment(twoEventRules, customer, { now: NOW, getEvents })).toBe(true);
    expect(getEvents).toHaveBeenCalledTimes(1);
  });
});

describe('evaluateSegment: groups', () => {
  const yes = cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] }, 'yes');
  const no = cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Doha'] }, 'no');

  it('AND needs all, OR needs one', () => {
    expect(evaluateSegment(group('and', [yes, no]), customer)).toBe(false);
    expect(evaluateSegment(group('or', [yes, no]), customer)).toBe(true);
  });

  it('NOT flips a group', () => {
    expect(evaluateSegment(group('and', [yes, no], 'g', true), customer)).toBe(true);
    expect(evaluateSegment(group('or', [yes], 'g', true), customer)).toBe(false);
  });

  it('nests groups to any depth', () => {
    const tree = group('and', [yes, group('or', [no, group('and', [yes], 'inner')], 'mid')]);
    expect(evaluateSegment(tree, customer)).toBe(true);
  });

  it('treats an empty AND as true and an empty OR as false', () => {
    expect(evaluateSegment(group('and', []), customer)).toBe(true);
    expect(evaluateSegment(group('or', []), customer)).toBe(false);
  });

  it('short-circuits: AND stops at the first false', () => {
    const getEvents = vi.fn(() => events);
    const eventRule = cond({
      fieldType: 'event',
      field: 'event.purchase',
      operator: 'atLeast',
      value: 1,
      withinDays: 30,
    });
    evaluateSegment(group('and', [no, eventRule]), customer, { getEvents });
    expect(getEvents).not.toHaveBeenCalled();
  });

  it('does not match unknown fields', () => {
    expect(run(cond({ fieldType: 'string', field: 'nope', operator: 'isNotSet', value: null }))).toBe(false);
    expect(readCustomerField(customer, 'nope')).toBeUndefined();
  });
});

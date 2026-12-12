/**
 * WHAT   Small builders for segment tests: a customer, events and conditions with fixed ids.
 * TOPIC  Testing: test data builders (the "Object Mother" pattern).
 * HOW    `makeCustomer({ city: 'Doha' })` returns a full, valid customer with your overrides.
 *        Conditions get readable ids (`c1`, `g1`) so assertions are easy to read.
 *        This file is only imported by tests; it is not exported from the module index.
 */
import { makeCustomerId, makeIdentityNodeId } from '../core/brand.ts';
import type { Customer, CustomerEvent, EventType } from '../entities/customer.ts';
import type { GroupOp, SegmentCondition, SegmentGroup, SegmentNode } from './types.ts';

/** "Now" used by evaluation tests. */
export const NOW = new Date('2026-12-01T12:00:00.000Z');

/**
 * A valid customer with overrides.
 * @example makeCustomer({ tier: 'gold' })
 */
export function makeCustomer(overrides: Partial<Customer> = {}): Customer {
  return {
    id: makeCustomerId('cus_000001'),
    firstName: 'Layla',
    lastName: 'Haddad',
    email: 'layla.haddad1@mail.test',
    phone: '+971 50 123 4567',
    city: 'Dubai',
    country: 'AE',
    tier: 'gold',
    lifetimeValue: 1200,
    createdAt: '2025-06-15T08:00:00.000Z',
    lastSeenAt: '2026-11-25T10:00:00.000Z',
    consent: { email: true, sms: false, ads: true },
    tags: ['vip', 'newsletter'],
    identifiers: [
      {
        type: 'email',
        id: makeIdentityNodeId('idn_1_0'),
        value: 'layla.haddad1@mail.test',
        firstSeenAt: '2025-06-15T08:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

/**
 * An event of `type`, `daysAgo` days before NOW.
 * @example makeEvent('purchase', 3)
 */
export function makeEvent(type: EventType, daysAgo: number, index = 0): CustomerEvent {
  return {
    id: `evt_${type}_${String(daysAgo)}_${String(index)}`,
    customerId: makeCustomerId('cus_000001'),
    type,
    channel: 'web',
    city: 'Dubai',
    occurredAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
    properties: {},
  };
}

/**
 * A group with a fixed id.
 * @example group('and', [cond])
 */
export function group(op: GroupOp, children: readonly SegmentNode[], id = 'g', not = false): SegmentGroup {
  return { kind: 'group', id, op, not, children };
}

/** Shortcut for test conditions: adds kind and id. @example cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] }) */
export function cond(condition: DistributiveOmit<SegmentCondition, 'kind' | 'id'>, id = 'c'): SegmentCondition {
  return { kind: 'condition', id, ...condition };
}

/** Omit that is applied to each member of a union separately (plain Omit merges the union). */
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

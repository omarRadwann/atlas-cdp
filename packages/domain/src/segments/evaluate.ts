/**
 * WHAT   `evaluateSegment`: answers "is this customer in the segment?" for one customer.
 * WHY    The mock server counts the audience with it, and the same code could run in a Web
 *        Worker over a sample. One pure function, unit tested, used everywhere.
 * TOPIC  Interpreter pattern; exhaustive `switch` on discriminated unions; lazy values.
 * HOW    Groups short-circuit: AND stops at the first false, OR at the first true; `not`
 *        flips the result. Conditions read the customer's value by field key and compare it
 *        with the operator. Event conditions count the customer's events of one type inside
 *        the last N days. Events are loaded lazily, and only once, so rules without event
 *        conditions never pay for them.
 * TRADE-OFF  Dates are compared as whole UTC days ("after 2026-05-01" means from May 2).
 *        Local-time days would need the user's time zone on the server.
 * SAY IT "The rule tree is a tiny language, and evaluateSegment is its interpreter."
 * SEE    packages/domain/src/segments/evaluate.test.ts, packages/mock-server/src/segments/estimate.ts,
 *        learn/patterns/visitor
 */
import { assertNever } from '../core/assert-never.ts';
import type { Customer, CustomerEvent } from '../entities/customer.ts';
import { EVENT_FIELD_PREFIX } from './fields.ts';
import type { SegmentCondition, SegmentNode } from './types.ts';

const DAY_MS = 86_400_000;

export interface EvaluateOptions {
  /** "Now" for relative rules ("in the last 30 days"). Injected so tests and seeded data are stable. */
  readonly now?: Date;
  /** Returns the customer's events. Called at most once, and only if a rule needs events. */
  readonly getEvents?: () => readonly CustomerEvent[];
}

/** A customer value as the evaluator sees it. */
export type FieldValue = string | number | boolean | readonly string[] | null;

/**
 * Reads one field of a customer by its catalog key. Unknown keys give undefined.
 * @example readCustomerField(customer, 'consent.email') // true
 */
export function readCustomerField(customer: Customer, key: string): FieldValue | undefined {
  switch (key) {
    case 'firstName':
      return customer.firstName;
    case 'lastName':
      return customer.lastName;
    case 'email':
      return customer.email;
    case 'city':
      return customer.city;
    case 'country':
      return customer.country;
    case 'tier':
      return customer.tier;
    case 'tags':
      return customer.tags;
    case 'lifetimeValue':
      return customer.lifetimeValue;
    case 'createdAt':
      return customer.createdAt;
    case 'lastSeenAt':
      return customer.lastSeenAt;
    case 'consent.email':
      return customer.consent.email;
    case 'consent.sms':
      return customer.consent.sms;
    case 'consent.ads':
      return customer.consent.ads;
    default:
      return undefined;
  }
}

/** Start of a `YYYY-MM-DD` day in UTC, in ms. NaN for bad input. */
function dayStart(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`);
}

/** Wraps a function so it runs at most once (memoisation of a lazy value). */
function once<T>(fn: () => T): () => T {
  let done = false;
  let value: T | undefined;
  return () => {
    if (!done) {
      value = fn();
      done = true;
    }
    // WHY the cast: `done` guarantees `value` was set, but TS cannot follow that.
    return value as T;
  };
}

interface Context {
  readonly now: number;
  readonly events: () => readonly CustomerEvent[];
}

/**
 * True when the customer matches the rule tree.
 * @example
 * evaluateSegment(root, customer, { now: new Date('2026-12-01'), getEvents: () => events });
 */
export function evaluateSegment(node: SegmentNode, customer: Customer, options: EvaluateOptions = {}): boolean {
  const getEvents = options.getEvents;
  const context: Context = {
    now: (options.now ?? new Date()).getTime(),
    events: once(() => (getEvents ? getEvents() : [])),
  };
  return evaluateNode(node, customer, context);
}

function evaluateNode(node: SegmentNode, customer: Customer, context: Context): boolean {
  if (node.kind === 'group') {
    // `every`/`some` stop early: this is the short-circuit that a plain fold cannot do.
    const result =
      node.op === 'and'
        ? node.children.every((child) => evaluateNode(child, customer, context))
        : node.children.some((child) => evaluateNode(child, customer, context));
    return node.not ? !result : result;
  }
  return evaluateCondition(node, customer, context);
}

function evaluateCondition(condition: SegmentCondition, customer: Customer, context: Context): boolean {
  if (condition.fieldType === 'event') {
    const type = condition.field.slice(EVENT_FIELD_PREFIX.length);
    const from = context.now - condition.withinDays * DAY_MS;
    let count = 0;
    for (const event of context.events()) {
      if (event.type !== type) continue;
      const at = Date.parse(event.occurredAt);
      if (at >= from && at <= context.now) count += 1;
    }
    switch (condition.operator) {
      case 'atLeast':
        return count >= condition.value;
      case 'atMost':
        return count <= condition.value;
      case 'exactly':
        return count === condition.value;
      default:
        return assertNever(condition);
    }
  }

  const raw = readCustomerField(customer, condition.field);
  if (raw === undefined) return false;

  switch (condition.fieldType) {
    case 'string': {
      const text = typeof raw === 'string' ? raw : '';
      // Text rules ignore case: "dubai" should match "Dubai".
      const actual = text.toLocaleLowerCase();
      switch (condition.operator) {
        case 'isSet':
          return text.trim() !== '';
        case 'isNotSet':
          return text.trim() === '';
        case 'equals':
          return actual === condition.value.toLocaleLowerCase();
        case 'notEquals':
          return actual !== condition.value.toLocaleLowerCase();
        case 'contains':
          return actual.includes(condition.value.toLocaleLowerCase());
        case 'startsWith':
          return actual.startsWith(condition.value.toLocaleLowerCase());
        default:
          return assertNever(condition);
      }
    }
    case 'number': {
      if (typeof raw !== 'number') return false;
      switch (condition.operator) {
        case 'eq':
          return raw === condition.value;
        case 'neq':
          return raw !== condition.value;
        case 'gt':
          return raw > condition.value;
        case 'gte':
          return raw >= condition.value;
        case 'lt':
          return raw < condition.value;
        case 'lte':
          return raw <= condition.value;
        case 'between': {
          const [min, max] = condition.value;
          return raw >= min && raw <= max;
        }
        default:
          return assertNever(condition);
      }
    }
    case 'date': {
      if (typeof raw !== 'string') return false;
      const at = Date.parse(raw);
      if (Number.isNaN(at)) return false;
      switch (condition.operator) {
        case 'before':
          return at < dayStart(condition.value);
        case 'after':
          return at >= dayStart(condition.value) + DAY_MS;
        case 'between': {
          const [from, to] = condition.value;
          return at >= dayStart(from) && at < dayStart(to) + DAY_MS;
        }
        case 'inLastDays':
          return at >= context.now - condition.value * DAY_MS && at <= context.now;
        case 'notInLastDays':
          return at < context.now - condition.value * DAY_MS;
        default:
          return assertNever(condition);
      }
    }
    case 'enum': {
      // A multi-value field (tags) matches "in" when it has ANY of the chosen values.
      const values: readonly string[] =
        typeof raw === 'string' ? [raw] : typeof raw === 'object' && raw !== null ? raw : [];
      const hit = values.some((value) => condition.value.includes(value));
      switch (condition.operator) {
        case 'in':
          return hit;
        case 'notIn':
          return !hit;
        default:
          return assertNever(condition);
      }
    }
    case 'boolean': {
      if (typeof raw !== 'boolean') return false;
      switch (condition.operator) {
        case 'isTrue':
          return raw;
        case 'isFalse':
          return !raw;
        default:
          return assertNever(condition);
      }
    }
    default:
      return assertNever(condition);
  }
}

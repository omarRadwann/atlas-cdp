/**
 * WHAT   Type-level tests: the compiler must ACCEPT valid operator/value pairs and REJECT invalid ones.
 * WHY    The main promise of `types.ts` is "an invalid rule does not compile". That promise is
 *        a behaviour too, so it gets tests.
 * TOPIC  Testing types with `expectTypeOf` and `@ts-expect-error`.
 * HOW    `expectTypeOf` checks inferred types. `@ts-expect-error` lines MUST fail to compile;
 *        if someone loosens a type and the line starts compiling, `pnpm typecheck` fails.
 */
import { describe, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import { OPERATORS } from './fields.ts';
import type { SegmentConditionSchema } from './schema.ts';
import type {
  AnyOperator,
  ConditionOf,
  FieldType,
  OperatorFor,
  SegmentCondition,
  SegmentNode,
  ValueFor,
} from './types.ts';

describe('operator and value types', () => {
  it('derives operators per field type', () => {
    expectTypeOf<OperatorFor<'boolean'>>().toEqualTypeOf<'isTrue' | 'isFalse'>();
    expectTypeOf<OperatorFor<'enum'>>().toEqualTypeOf<'in' | 'notIn'>();
    expectTypeOf<ValueFor<'number', 'between'>>().toEqualTypeOf<readonly [number, number]>();
    expectTypeOf<ValueFor<'string', 'isSet'>>().toEqualTypeOf<null>();
    expectTypeOf<'between'>().toExtend<AnyOperator>();
  });

  it('lists every operator at run time (OPERATORS is complete)', () => {
    type Listed<T extends FieldType> = (typeof OPERATORS)[T][number];
    // If an operator is added to OperatorValueMap but not to OPERATORS, these become non-never.
    expectTypeOf<Exclude<OperatorFor<'string'>, Listed<'string'>>>().toBeNever();
    expectTypeOf<Exclude<OperatorFor<'number'>, Listed<'number'>>>().toBeNever();
    expectTypeOf<Exclude<OperatorFor<'date'>, Listed<'date'>>>().toBeNever();
    expectTypeOf<Exclude<OperatorFor<'enum'>, Listed<'enum'>>>().toBeNever();
    expectTypeOf<Exclude<OperatorFor<'boolean'>, Listed<'boolean'>>>().toBeNever();
    expectTypeOf<Exclude<OperatorFor<'event'>, Listed<'event'>>>().toBeNever();
  });

  it('accepts valid conditions', () => {
    const range: ConditionOf<'number'> = {
      kind: 'condition',
      id: '1',
      fieldType: 'number',
      field: 'lifetimeValue',
      operator: 'between',
      value: [1, 2],
    };
    const event: SegmentCondition = {
      kind: 'condition',
      id: '2',
      fieldType: 'event',
      field: 'event.purchase',
      operator: 'atLeast',
      value: 3,
      withinDays: 30,
    };
    expectTypeOf(range).toExtend<SegmentNode>();
    expectTypeOf(event).toExtend<SegmentNode>();
  });

  it('rejects invalid operator/value pairs at compile time', () => {
    // @ts-expect-error 'between' needs a [min, max] tuple, not a single number.
    const badValue: ConditionOf<'number'> = {
      kind: 'condition',
      id: '1',
      fieldType: 'number',
      field: 'x',
      operator: 'between',
      value: 5,
    };
    const badOperator: ConditionOf<'number'> = {
      kind: 'condition',
      id: '1',
      fieldType: 'number',
      field: 'x',
      // WHY the directive sits here: after formatting, TypeScript reports the error on this line.
      // @ts-expect-error 'contains' is a string operator, not a number operator.
      operator: 'contains',
      value: 5,
    };
    // @ts-expect-error event conditions need a time window.
    const noWindow: SegmentCondition = {
      kind: 'condition',
      id: '1',
      fieldType: 'event',
      field: 'event.purchase',
      operator: 'atLeast',
      value: 1,
    };
    const extraWindow: SegmentCondition = {
      kind: 'condition',
      id: '1',
      fieldType: 'boolean',
      field: 'consent.ads',
      operator: 'isTrue',
      value: null,
      // @ts-expect-error only event conditions may have a time window.
      withinDays: 3,
    };
    expectTypeOf([badValue, badOperator, noWindow, extraWindow]).toBeArray();
  });

  it('narrows the value when the operator is checked', () => {
    const check = (condition: SegmentCondition) => {
      if (condition.fieldType === 'date' && condition.operator === 'between') {
        expectTypeOf(condition.value).toEqualTypeOf<readonly [string, string]>();
      }
      if (condition.fieldType === 'enum') {
        expectTypeOf(condition.value).toEqualTypeOf<readonly string[]>();
      }
    };
    expectTypeOf(check).toBeFunction();
  });

  it('keeps the zod schema output assignable to the hand-written type', () => {
    expectTypeOf<z.output<typeof SegmentConditionSchema>>().toEqualTypeOf<SegmentCondition>();
  });
});

/**
 * WHAT   Tests that the runtime type model (used by the conditional-types demo) gives the same
 *        answers as the real compiler. The compiler answers are the type tests in
 *        conditional-types-and-infer.lesson.tsx; this file checks the model side.
 * TOPIC  Testing a teaching model against the real thing.
 */
import { describe, expect, it } from 'vitest';
import {
  arr,
  evaluate,
  fn,
  format,
  OPERATIONS,
  prim,
  promise,
  type OperationName,
  type TypeValue,
} from './type-model.ts';

const cases: readonly [OperationName, TypeValue, string, string][] = [
  // operation, input, distributive result, wrapped result (same as the type tests)
  ['ElementType', [prim('string'), arr(prim('number'))], 'string | number', 'string | number[]'],
  ['ElementType', [arr(prim('string')), arr(prim('boolean'))], 'string | boolean', 'string | boolean'],
  ['Unwrap', [promise(prim('number')), prim('boolean')], 'number | boolean', 'Promise<number> | boolean'],
  ['ReturnOf', [fn(prim('Date')), prim('string')], 'Date', 'never'],
  ['NonNull', [prim('string'), prim('null'), prim('undefined')], 'string', 'string | null | undefined'],
  ['IsString', [prim('string'), prim('number')], "'yes' | 'no'", "'no'"],
  ['IsString', [], 'never', "'yes'"],
  ['NonNull', [], 'never', 'never'],
];

describe('type model', () => {
  it.each(cases)('%s matches the compiler', (name, input, distributed, wrapped) => {
    expect(format(evaluate(OPERATIONS[name], input, true).result)).toBe(distributed);
    expect(format(evaluate(OPERATIONS[name], input, false).result)).toBe(wrapped);
  });

  it('records one step per union member when distributing', () => {
    const { steps } = evaluate(OPERATIONS.ElementType, [prim('string'), arr(prim('number'))], true);
    // start, distribute, two members, join
    expect(steps).toHaveLength(5);
  });
});

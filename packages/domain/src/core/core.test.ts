/**
 * WHAT   Unit tests for the core helpers: branded ids, Result, ApiError, paging schemas.
 * TOPIC  Testing: pure functions and type guards.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiErrorMessage, isApiError } from './api-error.ts';
import { assertNever } from './assert-never.ts';
import { CustomerIdSchema, makeCustomerId } from './brand.ts';
import { cursorPageSchema, paginatedSchema } from './pagination.ts';
import { err, mapResult, ok, unwrapOr } from './result.ts';

describe('branded ids', () => {
  it('accept the right prefix and reject others', () => {
    expect(makeCustomerId('cus_1')).toBe('cus_1');
    expect(() => makeCustomerId('seg_1')).toThrow(TypeError);
    expect(CustomerIdSchema.safeParse('cus_9').success).toBe(true);
    expect(CustomerIdSchema.safeParse('pip_9').success).toBe(false);
    // A bare prefix fails as a normal parse error; it must not throw from inside the transform.
    expect(CustomerIdSchema.safeParse('cus_').success).toBe(false);
  });
});

describe('Result', () => {
  it('maps successes and passes failures through', () => {
    expect(mapResult(ok(2), (n) => n * 10)).toEqual(ok(20));
    expect(mapResult(err('bad'), (n: number) => n * 10)).toEqual(err('bad'));
    expect(unwrapOr(err('x'), 0)).toBe(0);
  });
});

describe('ApiError', () => {
  it('recognises errors and writes messages', () => {
    expect(isApiError({ kind: 'aborted' })).toBe(true);
    expect(isApiError({ kind: 'other' })).toBe(false);
    expect(isApiError(new Error('x'))).toBe(false);
    expect(apiErrorMessage({ kind: 'http', status: 403, code: 'forbidden', message: 'No' })).toBe('403: No');
  });
  it('assertNever throws at run time', () => {
    expect(() => assertNever('oops' as never)).toThrow(/Unexpected value/);
  });
});

describe('paging schemas', () => {
  it('validate offset and cursor pages', () => {
    expect(paginatedSchema(z.number()).safeParse({ items: [1], page: 1, pageSize: 10, total: 1 }).success).toBe(true);
    expect(paginatedSchema(z.number()).safeParse({ items: [1], page: 0, pageSize: 10, total: 1 }).success).toBe(false);
    expect(cursorPageSchema(z.string()).parse({ items: ['a'], nextCursor: null })).toEqual({
      items: ['a'],
      nextCursor: null,
    });
  });
});

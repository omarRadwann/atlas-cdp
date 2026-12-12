/**
 * WHAT   Unit tests for `validateSegment` (every issue code) and `parseSegment` (unknown input).
 * TOPIC  Testing validation: one failing example per rule, plus the happy path.
 */
import { describe, expect, it } from 'vitest';
import { cond, group } from './test-fixtures.ts';
import { MAX_CONDITIONS, MAX_GROUP_DEPTH } from './tree.ts';
import type { SegmentCondition, SegmentGroup } from './types.ts';
import { parseSegment, validateSegment, type SegmentIssueCode } from './validate.ts';

const codes = (root: SegmentGroup) => validateSegment(root).map((issue) => issue.code);
const one = (condition: SegmentCondition) => codes(group('and', [condition]));

describe('validateSegment', () => {
  it('accepts a valid tree', () => {
    const root = group('and', [
      cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] }, 'a'),
      group(
        'or',
        [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'between', value: [1, 2] }, 'b')],
        'g2',
      ),
    ]);
    expect(validateSegment(root)).toEqual([]);
  });

  it.each<[SegmentCondition, SegmentIssueCode]>([
    [cond({ fieldType: 'string', field: 'nope', operator: 'equals', value: 'x' }), 'unknownField'],
    [cond({ fieldType: 'string', field: 'city', operator: 'equals', value: 'x' }), 'fieldTypeMismatch'],
    [cond({ fieldType: 'string', field: 'email', operator: 'equals', value: '  ' }), 'emptyValue'],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'gt', value: Number.NaN }), 'badNumber'],
    [cond({ fieldType: 'number', field: 'lifetimeValue', operator: 'between', value: [9, 1] }), 'badRange'],
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'before', value: '2026-13-45' }), 'badDate'],
    [
      cond({ fieldType: 'date', field: 'createdAt', operator: 'between', value: ['2026-02-01', '2026-01-01'] }),
      'badRange',
    ],
    [cond({ fieldType: 'date', field: 'createdAt', operator: 'inLastDays', value: 0 }), 'badNumber'],
    [cond({ fieldType: 'enum', field: 'tier', operator: 'in', value: [] }), 'emptyValue'],
    [cond({ fieldType: 'enum', field: 'tier', operator: 'in', value: ['diamond'] }), 'unknownOption'],
    [
      cond({ fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 1.5, withinDays: 30 }),
      'badNumber',
    ],
    [cond({ fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 1, withinDays: 0 }), 'badWindow'],
  ])('%#: reports %s', (condition, code) => {
    expect(one(condition)).toEqual([code]);
  });

  it('reports a bad operator that came from untyped data', () => {
    // WHY the cast: this simulates JSON that skipped the schema; the type system would block it.
    const bad = {
      ...cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] }),
      operator: 'gt',
    } as unknown as SegmentCondition;
    expect(one(bad)).toEqual(['badOperator']);
  });

  it('reports empty groups with their path', () => {
    const issues = validateSegment(group('and', [group('or', [], 'empty')], 'root'));
    expect(issues).toEqual([expect.objectContaining({ code: 'emptyGroup', path: [0], nodeId: 'empty' })]);
  });

  it('reports groups nested too deep', () => {
    let node: SegmentGroup = group(
      'and',
      [cond({ fieldType: 'boolean', field: 'consent.ads', operator: 'isTrue', value: null })],
      'leaf',
    );
    for (let i = 0; i < MAX_GROUP_DEPTH; i++) node = group('and', [node], `g${String(i)}`);
    expect(codes(node)).toContain('tooDeep');
  });

  it('reports too many conditions', () => {
    const many = Array.from({ length: MAX_CONDITIONS + 1 }, (_, i) =>
      cond({ fieldType: 'boolean', field: 'consent.ads', operator: 'isTrue', value: null }, `c${String(i)}`),
    );
    expect(codes(group('and', many))).toEqual(['tooManyConditions']);
  });
});

describe('parseSegment', () => {
  it('returns ok with a typed tree for valid JSON', () => {
    const json: unknown = JSON.parse(
      JSON.stringify(group('and', [cond({ fieldType: 'enum', field: 'city', operator: 'in', value: ['Doha'] })])),
    );
    const result = parseSegment(json);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.children).toHaveLength(1);
  });

  it('returns shape issues with node paths for broken input', () => {
    const result = parseSegment({
      kind: 'group',
      id: 'r',
      op: 'and',
      not: false,
      children: [
        { kind: 'condition', id: 'x', fieldType: 'number', field: 'lifetimeValue', operator: 'between', value: 'oops' },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error[0]?.code).toBe('invalidShape');
      expect(result.error.some((issue) => issue.path.join() === '0')).toBe(true);
    }
  });

  it('rejects an operator that does not match the field type', () => {
    const result = parseSegment({
      kind: 'group',
      id: 'r',
      op: 'and',
      not: false,
      children: [
        { kind: 'condition', id: 'x', fieldType: 'boolean', field: 'consent.ads', operator: 'between', value: null },
      ],
    });
    expect(result.ok).toBe(false);
  });

  it('returns meaning issues after the shape passes', () => {
    const result = parseSegment(group('and', []));
    expect(result.ok ? [] : result.error.map((issue) => issue.code)).toEqual(['emptyGroup']);
  });
});

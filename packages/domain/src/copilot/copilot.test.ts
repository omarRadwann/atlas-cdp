/**
 * WHAT   Unit tests for the co-pilot parser, the answer tokenizer and the line diff.
 * WHY    The parser is a list of word rules; tests pin what each kind of sentence becomes, so a
 *        new synonym cannot quietly break an old one. Every result is also run through
 *        `parseSegment`, the same guard the UI uses.
 * TOPIC  Unit testing pure functions; testing a parser by its output tree.
 * SEE    packages/domain/src/copilot/parse.ts
 */
import { describe, expect, it } from 'vitest';
import { parseSegment, type SegmentNode } from '../segments/index.ts';
import { diffLines, normalizeText, parseCopilotSentence, segmentToLines, tokenizeAnswer } from './index.ts';

/** The tree without ids, so tests compare meaning, not random ids. */
function shape(node: SegmentNode): unknown {
  if (node.kind === 'group') return { op: node.op, children: node.children.map(shape) };
  const rest: Record<string, unknown> = { ...node };
  delete rest.id;
  delete rest.kind;
  return rest;
}

function parse(sentence: string) {
  const result = parseCopilotSentence(sentence);
  return { ...result, shape: shape(result.root), valid: parseSegment(result.root).ok };
}

describe('normalizeText', () => {
  it('folds case, Arabic letter forms and Arabic digits', () => {
    expect(normalizeText('أبوظبي  ٣ مرات')).toBe('ابوظبي 3 مرات');
    expect(normalizeText('  Gold   CUSTOMERS ')).toBe('gold customers');
  });
});

describe('parseCopilotSentence (English)', () => {
  it('turns cities, tiers and an event with a window into an AND group', () => {
    const result = parse('Gold customers in Dubai who bought last week');
    expect(result.valid).toBe(true);
    expect(result.shape).toEqual({
      op: 'and',
      children: [
        { fieldType: 'enum', field: 'tier', operator: 'in', value: ['gold'] },
        { fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] },
        { fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 1, withinDays: 7 },
      ],
    });
  });

  it('keeps "Dubai or Doha" as one list and spreads "not" over it', () => {
    const result = parse('VIP customers not in Dubai or Doha');
    expect(result.shape).toEqual({
      op: 'and',
      children: [
        { fieldType: 'enum', field: 'tags', operator: 'in', value: ['vip'] },
        { fieldType: 'enum', field: 'city', operator: 'notIn', value: ['Dubai', 'Doha'] },
      ],
    });
  });

  it('splits on an "or" between different kinds of rules', () => {
    const result = parse('bought at least 3 times in the last 30 days or opened an email this week');
    expect(result.shape).toEqual({
      op: 'or',
      children: [
        { fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 3, withinDays: 30 },
        { fieldType: 'event', field: 'event.email_open', operator: 'atLeast', value: 1, withinDays: 7 },
      ],
    });
    expect(result.notes).toContainEqual({ kind: 'orClauses', count: 2 });
  });

  it('reads money comparisons, ranges and "k"', () => {
    expect(parse('spent more than 5,000 AED').shape).toEqual({
      op: 'and',
      children: [{ fieldType: 'number', field: 'lifetimeValue', operator: 'gt', value: 5000 }],
    });
    expect(parse('lifetime value between 2k and 500').shape).toEqual({
      op: 'and',
      children: [{ fieldType: 'number', field: 'lifetimeValue', operator: 'between', value: [500, 2000] }],
    });
  });

  it('reads negated events, counts, activity, joining and consent', () => {
    const result = parse(
      'never opened the app, inactive for 60 days, joined in the last 2 weeks, no SMS consent, added to cart twice',
    );
    expect(result.valid).toBe(true);
    expect(result.shape).toEqual({
      op: 'and',
      children: [
        { fieldType: 'event', field: 'event.app_open', operator: 'exactly', value: 0, withinDays: 30 },
        { fieldType: 'date', field: 'lastSeenAt', operator: 'notInLastDays', value: 60 },
        { fieldType: 'date', field: 'createdAt', operator: 'inLastDays', value: 14 },
        { fieldType: 'boolean', field: 'consent.sms', operator: 'isFalse', value: null },
        { fieldType: 'event', field: 'event.add_to_cart', operator: 'atLeast', value: 2, withinDays: 30 },
      ],
    });
    // Two events had no window, so the default is used and reported.
    expect(result.notes.filter((note) => note.kind === 'defaultWindow')).toHaveLength(2);
  });

  it('reads "did not log in" as inactive, with its window', () => {
    const result = parse('customers in Doha who did not log in for 60 days');
    expect(result.shape).toEqual({
      op: 'and',
      children: [
        { fieldType: 'enum', field: 'city', operator: 'in', value: ['Doha'] },
        { fieldType: 'date', field: 'lastSeenAt', operator: 'notInLastDays', value: 60 },
      ],
    });
  });

  it('reports topics Atlas has no field for, and words it did not understand', () => {
    const result = parse('women in Dubai who love camels');
    expect(result.notes).toContainEqual({ kind: 'unsupported', text: 'women', topic: 'gender' });
    expect(result.notes).toContainEqual({ kind: 'notUnderstood', words: ['love', 'camels'] });
    expect(result.shape).toEqual({
      op: 'and',
      children: [{ fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] }],
    });
  });

  it('gives an empty group (invalid) when nothing is understood', () => {
    const result = parse('blah blah');
    expect(result.shape).toEqual({ op: 'and', children: [] });
    expect(result.valid).toBe(false);
  });

  it('prefers "Kuwait City" (a city) over "Kuwait" (a country)', () => {
    expect(parse('people in Kuwait City').shape).toEqual({
      op: 'and',
      children: [{ fieldType: 'enum', field: 'city', operator: 'in', value: ['Kuwait City'] }],
    });
  });
});

describe('parseCopilotSentence (Arabic)', () => {
  it('understands a city, a purchase and "last week"', () => {
    expect(parse('العملاء في دبي الذين اشتروا الأسبوع الماضي').shape).toEqual({
      op: 'and',
      children: [
        { fieldType: 'enum', field: 'city', operator: 'in', value: ['Dubai'] },
        { fieldType: 'event', field: 'event.purchase', operator: 'atLeast', value: 1, withinDays: 7 },
      ],
    });
  });

  it('understands a tier, two cities joined by "أو", and money with Arabic digits', () => {
    const result = parse('عملاء الفئة الذهبية في الرياض أو جدة الذين أنفقوا أكثر من ٥٠٠٠ درهم');
    expect(result.valid).toBe(true);
    expect(result.shape).toEqual({
      op: 'and',
      children: [
        { fieldType: 'enum', field: 'tier', operator: 'in', value: ['gold'] },
        { fieldType: 'enum', field: 'city', operator: 'in', value: ['Riyadh', 'Jeddah'] },
        { fieldType: 'number', field: 'lifetimeValue', operator: 'gt', value: 5000 },
      ],
    });
  });
});

describe('tokenizeAnswer', () => {
  it('splits JSON into small pieces that join back to the same text', () => {
    const text = JSON.stringify({ kind: 'group', children: [{ field: 'lifetimeValue', value: 5000 }] }, null, 2);
    const tokens = tokenizeAnswer(text);
    expect(tokens.length).toBeGreaterThan(10);
    expect(tokens.every((token) => token.length <= 6 || /^\s+$/.test(token))).toBe(true);
    expect(tokens.join('')).toBe(text);
  });
});

describe('segmentToLines and diffLines', () => {
  it('marks kept, removed and added lines', () => {
    const before = segmentToLines(parseCopilotSentence('in Dubai, gold').root, 'en');
    const after = segmentToLines(parseCopilotSentence('in Dubai, spent over 100').root, 'en');
    const diff = diffLines(before, after);
    expect(diff.map((line) => [line.kind, line.text])).toEqual([
      ['same', 'All of these (AND)'],
      ['same', 'City is any of Dubai'],
      ['removed', 'Loyalty tier is any of Gold'],
      ['added', 'Lifetime value (AED) is more than 100'],
    ]);
  });

  it('writes Arabic lines too', () => {
    const lines = segmentToLines(parseCopilotSentence('in Dubai').root, 'ar');
    expect(lines[0]).toEqual({ text: 'كل ما يلي (و)', depth: 0 });
    expect(lines[1]?.depth).toBe(1);
  });
});

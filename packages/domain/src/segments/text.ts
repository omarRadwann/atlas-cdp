/**
 * WHAT   `segmentToText`: turns a rule tree into a plain sentence in English or Arabic.
 * WHY    Nested AND/OR rules are hard to read as boxes. A sentence lets a marketer check
 *        "is this what I meant?" and is what the list page and the review step show.
 * TOPIC  Visitor pattern; `Record` lookups typed by mapped types; `Intl` formatting.
 * HOW    `foldSegment` turns each condition into "<field> <phrase>" and joins children with
 *        "and"/"or". Nested groups with more than one child get parentheses, and `not` adds
 *        "not (...)". Phrases live in a table typed as `{ [T in FieldType]: Record<OperatorFor<T>, ...> }`,
 *        so a missing operator phrase is a compile error.
 * TRADE-OFF  Phrases are in the domain, not in the i18n files, so the server and the
 *        co-pilot can describe a segment without React. The cost: two languages hard-coded here.
 * SAY IT "A mapped type over the operator map makes the phrase table complete by construction."
 * SEE    packages/domain/src/segments/visitor.ts, packages/domain/src/segments/text-query.test.ts
 */
import { findField, type SegmentFieldDef } from './fields.ts';
import type { FieldType, Locale, OperatorFor, SegmentCondition, SegmentNode, ValueFor } from './types.ts';
import { foldSegment } from './visitor.ts';


interface PhraseHelpers {
  readonly num: (n: number) => string;
  readonly list: (values: readonly string[]) => string;
  readonly multi: boolean;
}

/**
 * Every operator of every type must have a phrase, and each phrase receives exactly the value
 * type of its operator (nested mapped types = completeness AND value check).
 */
type PhraseTable = {
  readonly [T in FieldType]: {
    readonly [O in OperatorFor<T>]: (value: ValueFor<T, O>, helpers: PhraseHelpers) => string;
  };
};

/** A phrase seen from outside the table, where the value type is no longer known. */
type AnyPhrase = (value: never, helpers: PhraseHelpers) => string;

const q = (s: string) => `"${s}"`;

const EN: PhraseTable = {
  string: {
    equals: (v: string) => `is ${q(v)}`,
    notEquals: (v: string) => `is not ${q(v)}`,
    contains: (v: string) => `contains ${q(v)}`,
    startsWith: (v: string) => `starts with ${q(v)}`,
    isSet: () => 'is set',
    isNotSet: () => 'is empty',
  },
  number: {
    eq: (v: number, h) => `is ${h.num(v)}`,
    neq: (v: number, h) => `is not ${h.num(v)}`,
    gt: (v: number, h) => `is more than ${h.num(v)}`,
    gte: (v: number, h) => `is at least ${h.num(v)}`,
    lt: (v: number, h) => `is less than ${h.num(v)}`,
    lte: (v: number, h) => `is at most ${h.num(v)}`,
    between: (v: readonly [number, number], h) => `is between ${h.num(v[0])} and ${h.num(v[1])}`,
  },
  date: {
    before: (v: string) => `is before ${v}`,
    after: (v: string) => `is after ${v}`,
    between: (v: readonly [string, string]) => `is between ${v[0]} and ${v[1]}`,
    inLastDays: (v: number, h) => `is in the last ${h.num(v)} days`,
    notInLastDays: (v: number, h) => `is more than ${h.num(v)} days ago`,
  },
  enum: {
    in: (v: readonly string[], h) => `${h.multi ? 'has any of' : 'is any of'} ${h.list(v)}`,
    notIn: (v: readonly string[], h) => `${h.multi ? 'has none of' : 'is none of'} ${h.list(v)}`,
  },
  boolean: {
    isTrue: () => 'is yes',
    isFalse: () => 'is no',
  },
  event: {
    atLeast: (v: number, h) => `at least ${h.num(v)} ${v === 1 ? 'time' : 'times'}`,
    atMost: (v: number, h) => `at most ${h.num(v)} ${v === 1 ? 'time' : 'times'}`,
    exactly: (v: number, h) => `exactly ${h.num(v)} ${v === 1 ? 'time' : 'times'}`,
  },
};

const AR: PhraseTable = {
  string: {
    equals: (v: string) => `يساوي ${q(v)}`,
    notEquals: (v: string) => `لا يساوي ${q(v)}`,
    contains: (v: string) => `يحتوي على ${q(v)}`,
    startsWith: (v: string) => `يبدأ بـ ${q(v)}`,
    isSet: () => 'محدد',
    isNotSet: () => 'فارغ',
  },
  number: {
    eq: (v: number, h) => `يساوي ${h.num(v)}`,
    neq: (v: number, h) => `لا يساوي ${h.num(v)}`,
    gt: (v: number, h) => `أكبر من ${h.num(v)}`,
    gte: (v: number, h) => `لا يقل عن ${h.num(v)}`,
    lt: (v: number, h) => `أقل من ${h.num(v)}`,
    lte: (v: number, h) => `لا يزيد عن ${h.num(v)}`,
    between: (v: readonly [number, number], h) => `بين ${h.num(v[0])} و${h.num(v[1])}`,
  },
  date: {
    before: (v: string) => `قبل ${v}`,
    after: (v: string) => `بعد ${v}`,
    between: (v: readonly [string, string]) => `بين ${v[0]} و${v[1]}`,
    inLastDays: (v: number, h) => `خلال آخر ${h.num(v)} يومًا`,
    notInLastDays: (v: number, h) => `منذ أكثر من ${h.num(v)} يومًا`,
  },
  enum: {
    in: (v: readonly string[], h) => `${h.multi ? 'يتضمن أيًّا من' : 'أحد'}: ${h.list(v)}`,
    notIn: (v: readonly string[], h) => `${h.multi ? 'لا يتضمن أيًّا من' : 'ليس أيًّا من'}: ${h.list(v)}`,
  },
  boolean: {
    isTrue: () => 'نعم',
    isFalse: () => 'لا',
  },
  event: {
    atLeast: (v: number, h) => `${h.num(v)} مرة على الأقل`,
    atMost: (v: number, h) => `${h.num(v)} مرة على الأكثر`,
    exactly: (v: number, h) => `${h.num(v)} مرة بالضبط`,
  },
};

const WORDS = {
  en: { and: ' and ', or: ' or ', not: 'not', empty: '(no rules)', within: (d: string) => `in the last ${d} days` },
  ar: { and: ' و ', or: ' أو ', not: 'ليس', empty: '(لا توجد قواعد)', within: (d: string) => `خلال آخر ${d} يومًا` },
} as const;

/** Intl locale per app language (Arabic as used in the Gulf). */
const NUMBER_LOCALE: Record<Locale, string> = { en: 'en-US', ar: 'ar-AE' };

export interface SegmentTextOptions {
  /** Field catalog for labels; the built-in catalog by default. */
  readonly fields?: readonly SegmentFieldDef[];
}

/**
 * Describes a rule tree in plain language.
 * @example
 * segmentToText(root, 'en'); // 'City is any of Dubai, Doha and Lifetime value (AED) is at least 500'
 */
export function segmentToText(node: SegmentNode, locale: Locale, options: SegmentTextOptions = {}): string {
  const fields = options.fields;
  const words = WORDS[locale];
  const numberFormat = new Intl.NumberFormat(NUMBER_LOCALE[locale]);

  return foldSegment<string>(node, {
    condition: (condition) => conditionToText(condition, locale, numberFormat, fields),
    group: (group, children, path) => {
      if (children.length === 0) return group.not ? `${words.not} ${words.empty}` : words.empty;
      const joined = children.join(group.op === 'and' ? words.and : words.or);
      const isRoot = path.length === 0;
      // Parentheses only where they change the meaning: nested groups with more than one rule.
      const wrapped = children.length > 1 && (!isRoot || group.not) ? `(${joined})` : joined;
      return group.not ? `${words.not} ${wrapped}` : wrapped;
    },
  });
}

/**
 * One condition as text, e.g. 'Loyalty tier is any of Gold, Platinum'.
 * @example conditionToText(cond, 'en', new Intl.NumberFormat('en-US'))
 */
export function conditionToText(
  condition: SegmentCondition,
  locale: Locale,
  numberFormat: Intl.NumberFormat = new Intl.NumberFormat(NUMBER_LOCALE[locale]),
  fields?: readonly SegmentFieldDef[],
): string {
  const field = findField(condition.field, fields);
  const label = field ? field.label[locale] : condition.field;
  const optionLabel = (value: string) => field?.options?.find((o) => o.value === value)?.label[locale] ?? value;
  const helpers: PhraseHelpers = {
    num: (n) => numberFormat.format(n),
    list: (values) => values.map(optionLabel).join(locale === 'ar' ? '، ' : ', '),
    multi: field?.multi === true,
  };
  const table = locale === 'ar' ? AR : EN;
  // WHY the widened lookup: the pair (fieldType, operator) is correct by type, but indexing a
  // table by two correlated unions is beyond what TS can track, so we read through `Phrase`.
  const phrases: Record<string, AnyPhrase | undefined> = table[condition.fieldType];
  const phrase = phrases[condition.operator];
  const text = phrase ? phrase(condition.value as never, helpers) : condition.operator;
  if (condition.fieldType === 'event') {
    return `${label} ${text} ${WORDS[locale].within(helpers.num(condition.withinDays))}`;
  }
  return `${label} ${text}`;
}

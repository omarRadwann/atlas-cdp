/**
 * WHAT   The co-pilot's local, rule-based parser: a sentence in English or simple Arabic ->
 *        a segment rule tree (the same AST the builder edits) plus notes that explain it.
 * WHY    "Gold customers in Dubai who bought in the last week" should become a real segment
 *        without a server or an AI model. The site is static (GitHub Pages), so no API key may
 *        ship to the page; a small parser runs in the browser instead.
 * TOPIC  Parsing to a typed AST; Chain of rules (each rule finds and consumes its phrases);
 *        discriminated unions for the notes.
 * HOW    1. Normalise the sentence (normalize.ts).
 *        2. Run the rules in a fixed order. Each rule finds its phrases with a regular expression
 *           and "consumes" them (masks them with spaces), so a later rule cannot reuse the words.
 *           Order matters: "Kuwait City" before "Kuwait", consent before events, events before money.
 *        3. Time windows ("last week") attach to the nearest event or activity phrase.
 *        4. Split into OR clauses on an "or" that is NOT inside a list ("Dubai or Doha" is a list).
 *        5. Merge mentions of one list field into one "is any of" rule, then build the tree with
 *           `createGroup`. Words no rule used are reported, never silently dropped.
 * TRADE-OFF  A rule parser is predictable, testable and free, but it only knows its word lists.
 *        An LLM understands far more phrasing but can invent fields, costs money per call and
 *        needs a server to hide its key. Either way the output is checked by `parseSegment`.
 * SAY IT "The co-pilot is a deterministic parser to our typed AST, and its output goes through
 *        the same zod validation as any untrusted input."
 * SEE    packages/domain/src/copilot/lexicon.ts, packages/domain/src/segments/validate.ts
 *        (`parseSegment`), apps/portal/src/features/copilot/README.md, learn/typescript/discriminated-unions
 */
import { findField } from '../segments/fields.ts';
import { createGroup, makeNodeId } from '../segments/tree.ts';
import type { SegmentCondition, SegmentGroup, SegmentNode } from '../segments/types.ts';
import {
  ACTIVE_WORDS,
  COMPARISON_WORDS,
  CONSENT_NO_WORDS,
  CONSENT_WORDS,
  CONSENT_YES_WORDS,
  ENUM_FIELD_ORDER,
  ENUM_NEGATION_WORDS,
  ENUM_WORDS,
  EVENT_NEGATION_WORDS,
  EVENT_WORDS,
  INACTIVE_WORDS,
  JOINED_WORDS,
  MONEY_WORDS,
  NUMBER_WORDS,
  STOP_WORDS,
  UNSUPPORTED_WORDS,
  WINDOW_UNITS,
  WINDOW_WORDS,
  type Comparison,
  type ConsentField,
  type EnumFieldKey,
  type UnsupportedTopic,
} from './lexicon.ts';
import { alternatives, normalizeText } from './normalize.ts';
import type { EventType } from '../entities/customer.ts';

/** Default time window, in days, when the sentence names an event but no window. */
export const DEFAULT_WINDOW_DAYS = 30;

/**
 * One note about the parse, shown to the user next to the result.
 * A discriminated union on `kind`: the UI switches on it and TypeScript checks every case.
 */
export type CopilotNote =
  | { readonly kind: 'recognised'; readonly text: string; readonly field: string }
  | { readonly kind: 'defaultWindow'; readonly text: string; readonly days: number }
  | { readonly kind: 'unsupported'; readonly text: string; readonly topic: UnsupportedTopic }
  | { readonly kind: 'notUnderstood'; readonly words: readonly string[] }
  | { readonly kind: 'orClauses'; readonly count: number };

/** The parser's result: the proposed tree and notes. The tree is NOT trusted yet (see `parseSegment`). */
export interface CopilotParse {
  /** The sentence after normalisation (lower case, one spelling per letter). */
  readonly normalized: string;
  readonly root: SegmentGroup;
  readonly notes: readonly CopilotNote[];
}

/** A phrase a rule found. `enumKey` is set for list fields, so mentions can be merged later. */
interface Found {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly field: string;
  /** Builds the condition; for events and activity, after the time window is known. */
  readonly build: (windowDays: number | null) => SegmentCondition;
  readonly needsWindow: boolean;
  readonly enumKey?: { readonly field: EnumFieldKey; readonly value: string; negated: boolean };
}

/** A time window phrase ("last week" = 7 days). */
interface Window {
  readonly start: number;
  readonly end: number;
  readonly days: number;
}

/**
 * Keeps the sentence and a "masked" copy where used words are blanked out.
 * WHY masking (not deleting): indexes stay the same, so every phrase keeps its position, and
 * positions decide which window belongs to which event and which "or" splits clauses.
 */
class Scanner {
  readonly text: string;
  private masked: string;

  constructor(text: string) {
    this.text = text;
    this.masked = text;
  }

  /** All matches of a global regex in the not-yet-used text. */
  matches(regex: RegExp): RegExpExecArray[] {
    return [...this.masked.matchAll(regex)];
  }

  /** Marks a range as used. */
  consume(start: number, end: number): void {
    this.masked = this.masked.slice(0, start) + ' '.repeat(end - start) + this.masked.slice(end);
  }

  /** What is left: the words no rule used. */
  leftover(): string {
    return this.masked;
  }
}

const re = (source: string) => new RegExp(source, 'gu');
const NUM = '(\\d[\\d,]*(?:\\.\\d+)?)';

/** Reads "5,000", "2.5" or "5" plus an optional "k" / "thousand" as a number. */
function readNumber(digits: string | undefined, thousands: string | undefined): number | null {
  if (digits === undefined) return null;
  const value = Number(digits.replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  return thousands ? value * 1000 : value;
}

/** Finds the comparison a phrase starts with. */
function comparisonOf(text: string | undefined): Comparison | null {
  if (!text) return null;
  const clean = normalizeText(text);
  return COMPARISON_WORDS.find((entry) => entry.words.some((word) => normalizeText(word) === clean))?.op ?? null;
}

const comparisonSource = alternatives(COMPARISON_WORDS.flatMap((entry) => entry.words));

// ---------------------------------------------------------------------------------------------
// Rules. Each one reads the scanner, consumes what it used and returns what it found.
// ---------------------------------------------------------------------------------------------

/** Words for topics Atlas has no field for (gender, age, income): consumed and reported. */
function findUnsupported(scanner: Scanner): CopilotNote[] {
  const notes: CopilotNote[] = [];
  for (const topic of Object.keys(UNSUPPORTED_WORDS) as UnsupportedTopic[]) {
    for (const match of scanner.matches(re(alternatives(UNSUPPORTED_WORDS[topic])))) {
      scanner.consume(match.index, match.index + match[0].length);
      notes.push({ kind: 'unsupported', text: match[0], topic });
    }
  }
  return notes;
}

/** Cities, countries, tiers and tags, with an optional "not" in front. */
function findEnumMentions(scanner: Scanner): Found[] {
  const found: Found[] = [];
  const negation = alternatives(ENUM_NEGATION_WORDS);
  for (const field of ENUM_FIELD_ORDER) {
    const options: Record<string, readonly string[]> = ENUM_WORDS[field];
    // Normalised word -> option value, to know WHICH option a match named.
    const lookup = new Map<string, string>();
    for (const [value, words] of Object.entries(options)) {
      for (const word of words) lookup.set(normalizeText(word), value);
    }
    const regex = re(`(?:(${negation})\\s+(?:the\\s+)?)?(${alternatives(Object.values(options).flat())})`);
    for (const match of scanner.matches(regex)) {
      const word = (match[2] ?? '').replace(/\s+/g, ' ');
      // WHY the second lookup: an Arabic word may carry a one-letter prefix (و / ب / ل / ف).
      const value = lookup.get(word) ?? lookup.get(word.slice(1));
      if (value === undefined) continue;
      scanner.consume(match.index, match.index + match[0].length);
      found.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        field,
        needsWindow: false,
        build: () => enumCondition(field, [value], false),
        enumKey: { field, value, negated: match[1] !== undefined },
      });
    }
  }
  return found;
}

function enumCondition(field: EnumFieldKey, values: readonly string[], negated: boolean): SegmentCondition {
  return {
    kind: 'condition',
    id: makeNodeId(),
    fieldType: 'enum',
    field,
    operator: negated ? 'notIn' : 'in',
    value: values,
  };
}

function booleanCondition(field: ConsentField, yes: boolean): SegmentCondition {
  return {
    kind: 'condition',
    id: makeNodeId(),
    fieldType: 'boolean',
    field,
    operator: yes ? 'isTrue' : 'isFalse',
    value: null,
  };
}

/** "opted in to email", "no SMS consent", "الموافقة على البريد". */
function findConsent(scanner: Scanner): Found[] {
  const found: Found[] = [];
  const yes = alternatives(CONSENT_YES_WORDS);
  const no = alternatives(CONSENT_NO_WORDS);
  for (const field of Object.keys(CONSENT_WORDS) as ConsentField[]) {
    const channel = alternatives(CONSENT_WORDS[field]);
    const patterns: readonly { readonly regex: RegExp; readonly answer: (m: RegExpExecArray) => boolean }[] = [
      // "no consent to email" / "opted in to email": the answer word comes first.
      { regex: re(`(?:(${no})|(${yes}))\\s+(?:the\\s+|our\\s+)?${channel}`), answer: (m) => m[1] === undefined },
      // "no email consent" / "without email consent" / "email consent" / "email opt-in".
      {
        regex: re(`(?:(no|without|بدون)\\s+)?${channel}\\s+(?:consent|opt[- ]?in|opted in|subscribers?|موافقه)`),
        answer: (m) => m[1] === undefined,
      },
      // "email opt-out".
      { regex: re(`${channel}\\s+(?:opt[- ]?outs?|opted out)`), answer: () => false },
    ];
    for (const { regex, answer } of patterns) {
      for (const match of scanner.matches(regex)) {
        scanner.consume(match.index, match.index + match[0].length);
        const isYes = answer(match);
        found.push({
          start: match.index,
          end: match.index + match[0].length,
          text: match[0],
          field,
          needsWindow: false,
          build: () => booleanCondition(field, isYes),
        });
      }
    }
  }
  return found;
}

/** How a count phrase reads: "at least 3 times" -> atLeast 3. */
function countFrom(op: Comparison | null, n: number): { operator: 'atLeast' | 'atMost' | 'exactly'; value: number } {
  switch (op) {
    case 'gt':
      return { operator: 'atLeast', value: n + 1 };
    case 'lt':
      return { operator: 'atMost', value: Math.max(0, n - 1) };
    case 'lte':
      return { operator: 'atMost', value: n };
    case 'eq':
      return { operator: 'exactly', value: n };
    case 'gte':
    case 'between':
    case null:
      // WHY "at least" by default: "bought 3 times" almost always means "3 or more" in marketing.
      return { operator: 'atLeast', value: n };
  }
}

const NUMBER_WORD_SOURCE = alternatives(Object.keys(NUMBER_WORDS));
const NUMBER_WORD_LOOKUP = new Map(Object.entries(NUMBER_WORDS).map(([word, n]) => [normalizeText(word), n]));
// "at least 3 times", "3+ times", "twice", "more than two times", "3 مرات".
const COUNT_REGEX = new RegExp(
  `^\\s*(?:(?:something|anything|items?|products?|online|again)\\s+)?(?:(${comparisonSource})\\s+)?(?:(\\d+)|(${NUMBER_WORD_SOURCE}))\\s*(\\+|or more|او اكثر)?\\s*(times?|مرات|مره)?`,
  'u',
);

/** Events: "bought", "never opened the app", "اشترى 3 مرات". The count is read right after the verb. */
function findEvents(scanner: Scanner): Found[] {
  const found: Found[] = [];
  const negation = alternatives(EVENT_NEGATION_WORDS);
  for (const type of Object.keys(EVENT_WORDS) as EventType[]) {
    const regex = re(`(?:(${negation})\\s+(?:yet\\s+|ever\\s+)?)?(${alternatives(EVENT_WORDS[type])})`);
    for (const match of scanner.matches(regex)) {
      let end = match.index + match[0].length;
      const negated = match[1] !== undefined;
      let count: { operator: 'atLeast' | 'atMost' | 'exactly'; value: number } = { operator: 'atLeast', value: 1 };
      const after = COUNT_REGEX.exec(scanner.leftover().slice(end));
      const n = after
        ? after[2] !== undefined
          ? Number(after[2])
          : NUMBER_WORD_LOOKUP.get(normalizeText(after[3] ?? ''))
        : undefined;
      // A bare number word needs "times" unless it already means a count (once, twice, مرتين).
      const isCount =
        after !== null &&
        n !== undefined &&
        (after[5] !== undefined || after[4] !== undefined || /once|twice|مرتين|مره/u.test(after[0]));
      if (after && isCount) {
        const op = after[4] !== undefined ? 'gte' : comparisonOf(after[1]);
        count = countFrom(op, n);
        end += after[0].length;
      }
      if (negated) count = { operator: 'exactly', value: 0 };
      scanner.consume(match.index, end);
      const finalCount = count;
      found.push({
        start: match.index,
        end,
        text: scanner.text.slice(match.index, end),
        field: `event.${type}`,
        needsWindow: true,
        build: (days) => ({
          kind: 'condition',
          id: makeNodeId(),
          fieldType: 'event',
          field: `event.${type}`,
          operator: finalCount.operator,
          value: finalCount.value,
          withinDays: days ?? DEFAULT_WINDOW_DAYS,
        }),
      });
    }
  }
  return found;
}

/** "inactive", "active", "joined": date rules that also take a window. */
function findActivity(scanner: Scanner): Found[] {
  const found: Found[] = [];
  const rules = [
    { words: INACTIVE_WORDS, field: 'lastSeenAt', operator: 'notInLastDays' },
    { words: ACTIVE_WORDS, field: 'lastSeenAt', operator: 'inLastDays' },
    { words: JOINED_WORDS, field: 'createdAt', operator: 'inLastDays' },
  ] as const;
  for (const rule of rules) {
    for (const match of scanner.matches(re(`(?:been\\s+)?(?:${alternatives(rule.words)})`))) {
      scanner.consume(match.index, match.index + match[0].length);
      found.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        field: rule.field,
        needsWindow: true,
        build: (days) => ({
          kind: 'condition',
          id: makeNodeId(),
          fieldType: 'date',
          field: rule.field,
          operator: rule.operator,
          value: days ?? DEFAULT_WINDOW_DAYS,
        }),
      });
    }
  }
  return found;
}

/** Money: "spent more than 5,000", "LTV between 100 and 500", "انفقوا اكثر من 5000 درهم". */
function findMoney(scanner: Scanner): Found[] {
  const found: Found[] = [];
  const thousand = '(k|thousand|الف)?';
  const currency = '(?:\\s*(?:aed|dirhams?|درهم))?';
  const regex = re(
    `(?:${alternatives(MONEY_WORDS)})\\s+(?:(?:is|of|a total of|in total)\\s+)?(?:(${comparisonSource})\\s+)?(?:aed\\s*)?${NUM}\\s*${thousand}${currency}(?:\\s*(?:and|to|-|و|الي)\\s*(?:aed\\s*)?${NUM}\\s*${thousand}${currency})?`,
  );
  for (const match of scanner.matches(regex)) {
    const first = readNumber(match[2], match[3]);
    const second = readNumber(match[4], match[5]);
    if (first === null) continue;
    scanner.consume(match.index, match.index + match[0].length);
    const op = second !== null ? 'between' : (comparisonOf(match[1]) ?? 'gte');
    const condition = (): SegmentCondition => {
      const base = { kind: 'condition', id: makeNodeId(), fieldType: 'number', field: 'lifetimeValue' } as const;
      if (op === 'between') {
        const low = Math.min(first, second ?? first);
        const high = Math.max(first, second ?? first);
        return { ...base, operator: 'between', value: [low, high] };
      }
      return { ...base, operator: op, value: first };
    };
    found.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
      field: 'lifetimeValue',
      needsWindow: false,
      build: condition,
    });
  }
  return found;
}

/** First name: "named Sara", "اسمها سارة". */
function findName(scanner: Scanner): Found[] {
  const found: Found[] = [];
  const regex = re(`(?:named|called|first name(?: is)?|${alternatives(['اسمه', 'اسمها', 'اسمهم'])})\\s+([\\p{L}]{2,})`);
  for (const match of scanner.matches(regex)) {
    const raw = match[1] ?? '';
    // WHY capitalise: seeded names are stored as "Sara"; the evaluator compares case-insensitively anyway.
    const name = raw.charAt(0).toUpperCase() + raw.slice(1);
    scanner.consume(match.index, match.index + match[0].length);
    found.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
      field: 'firstName',
      needsWindow: false,
      build: () => ({
        kind: 'condition',
        id: makeNodeId(),
        fieldType: 'string',
        field: 'firstName',
        operator: 'equals',
        value: name,
      }),
    });
  }
  return found;
}

/** Time windows: "last week", "in the past 14 days", "آخر 3 أيام", "for 60 days". */
function findWindows(scanner: Scanner): Window[] {
  const windows: Window[] = [];
  for (const entry of WINDOW_WORDS) {
    for (const match of scanner.matches(
      re(`(?:(?:in|during|within|over|since)\\s+)?(?:${alternatives(entry.words)})`),
    )) {
      scanner.consume(match.index, match.index + match[0].length);
      windows.push({ start: match.index, end: match.index + match[0].length, days: entry.days });
    }
  }
  for (const unit of WINDOW_UNITS) {
    const regex = re(
      `(?:(?:in|during|within|over|for|since)\\s+)?(?:the\\s+)?(?:(?:last|past|previous|اخر|خلال اخر|في اخر|منذ)\\s+)?(\\d+)\\s*(?:${alternatives(unit.words)})`,
    );
    for (const match of scanner.matches(regex)) {
      const n = Number(match[1]);
      if (!Number.isInteger(n) || n < 1) continue;
      scanner.consume(match.index, match.index + match[0].length);
      windows.push({ start: match.index, end: match.index + match[0].length, days: n * unit.days });
    }
  }
  return windows;
}

// ---------------------------------------------------------------------------------------------
// Assembly: windows -> anchors, clauses, merged lists, the tree.
// ---------------------------------------------------------------------------------------------

/** Gives each window to the closest phrase that needs one (the one before it, else the one after). */
function attachWindows(found: readonly Found[], windows: readonly Window[]): Map<Found, number> {
  const result = new Map<Found, number>();
  const anchors = found.filter((f) => f.needsWindow).sort((a, b) => a.start - b.start);
  for (const window of windows) {
    const before = [...anchors].reverse().find((a) => a.end <= window.start && !result.has(a));
    const after = anchors.find((a) => a.start >= window.end && !result.has(a));
    const target = before ?? after;
    if (target) result.set(target, window.days);
  }
  return result;
}

/** Positions of the "or" words that split the sentence into separate rules. */
function clauseBreaks(scanner: Scanner, found: readonly Found[]): number[] {
  const breaks: number[] = [];
  for (const match of scanner.matches(re(alternatives(['or', 'او'])))) {
    const before = [...found].sort((a, b) => b.end - a.end).find((f) => f.end <= match.index);
    const after = [...found].sort((a, b) => a.start - b.start).find((f) => f.start >= match.index + match[0].length);
    if (!before || !after) continue;
    // "Dubai or Doha" is ONE list, not two rules.
    const sameList = before.enumKey !== undefined && before.enumKey.field === after.enumKey?.field;
    if (!sameList) breaks.push(match.index);
  }
  return breaks;
}

/**
 * "not in Dubai or Doha": the "not" covers the whole list, so later mentions joined only by
 * commas, "or" or "and" inherit it.
 */
function spreadNegation(found: readonly Found[], text: string): void {
  const sorted = [...found].filter((f) => f.enumKey).sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (!prev?.enumKey || !cur?.enumKey) continue;
    if (prev.enumKey.field !== cur.enumKey.field || !prev.enumKey.negated) continue;
    const between = text.slice(prev.end, cur.start);
    if (/^[\s,]*(?:or|and|nor|و|او)?[\s,]*$/u.test(between)) cur.enumKey.negated = true;
  }
}

/** Builds the conditions of one clause, merging list mentions into one "is any of" rule. */
function buildClause(items: readonly Found[], windows: Map<Found, number>): SegmentCondition[] {
  const sorted = [...items].sort((a, b) => a.start - b.start);
  const lists = new Map<string, { field: EnumFieldKey; negated: boolean; values: string[] }>();
  const out: { start: number; make: () => SegmentCondition }[] = [];
  for (const item of sorted) {
    if (item.enumKey) {
      const key = `${item.enumKey.field}:${String(item.enumKey.negated)}`;
      const list = lists.get(key);
      if (list) {
        if (!list.values.includes(item.enumKey.value)) list.values.push(item.enumKey.value);
        continue;
      }
      const created = { field: item.enumKey.field, negated: item.enumKey.negated, values: [item.enumKey.value] };
      lists.set(key, created);
      out.push({ start: item.start, make: () => enumCondition(created.field, created.values, created.negated) });
    } else {
      out.push({ start: item.start, make: () => item.build(windows.get(item) ?? null) });
    }
  }
  return out.map((entry) => entry.make());
}

/** Words the rules did not use and that are not filler words. */
function notUnderstood(leftover: string): string[] {
  const stop = new Set(STOP_WORDS.map(normalizeText));
  return leftover.split(/[\s,.!?؟;:()"]+/u).filter((word) => word.length > 1 && !stop.has(word) && !/^\d+$/.test(word));
}

/**
 * Parses a sentence into a proposed segment tree with notes.
 * The result is a proposal: call `parseSegment(result.root)` before using it.
 * @example
 * const { root, notes } = parseCopilotSentence('Gold customers in Dubai who bought last week');
 * // root: AND( tier in [gold], city in [Dubai], purchase atLeast 1 within 7 days )
 */
export function parseCopilotSentence(sentence: string): CopilotParse {
  const normalized = normalizeText(sentence);
  const scanner = new Scanner(normalized);
  const notes: CopilotNote[] = [];

  // Order matters (see HOW in the header).
  notes.push(...findUnsupported(scanner));
  const found: Found[] = [
    ...findEnumMentions(scanner),
    ...findConsent(scanner),
    ...findEvents(scanner),
    ...findActivity(scanner),
    ...findMoney(scanner),
    ...findName(scanner),
  ];
  const windows = findWindows(scanner);
  const windowFor = attachWindows(found, windows);
  spreadNegation(found, normalized);

  for (const item of [...found].sort((a, b) => a.start - b.start)) {
    notes.push({ kind: 'recognised', text: item.text.trim(), field: item.field });
    if (item.needsWindow && !windowFor.has(item)) {
      notes.push({ kind: 'defaultWindow', text: item.text.trim(), days: DEFAULT_WINDOW_DAYS });
    }
  }

  // Split into OR clauses.
  const breaks = clauseBreaks(scanner, found);
  const clauses: Found[][] = Array.from({ length: breaks.length + 1 }, () => []);
  for (const item of found) {
    const index = breaks.filter((at) => at < item.start).length;
    clauses[index]?.push(item);
  }
  const built = clauses.map((items) => buildClause(items, windowFor)).filter((conditions) => conditions.length > 0);

  let root: SegmentGroup;
  if (built.length <= 1) {
    root = createGroup('and', built[0] ?? []);
  } else {
    notes.push({ kind: 'orClauses', count: built.length });
    const children: SegmentNode[] = built.map((conditions) =>
      conditions.length === 1 && conditions[0] ? conditions[0] : createGroup('and', conditions),
    );
    root = createGroup('or', children);
  }

  const leftover = notUnderstood(scanner.leftover());
  if (leftover.length > 0) notes.push({ kind: 'notUnderstood', words: leftover });

  return { normalized, root, notes };
}

/**
 * The field label for a note, in one language (falls back to the key).
 * @example fieldLabel('city', 'ar') // 'المدينة'
 */
export function fieldLabel(key: string, locale: 'en' | 'ar'): string {
  return findField(key)?.label[locale] ?? key;
}

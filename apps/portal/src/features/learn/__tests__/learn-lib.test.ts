/**
 * WHAT   Unit tests for the Learn feature's pure helpers: highlighter, search, neighbours, progress store.
 * WHY    These functions hold the logic; testing them without React is fast and exact.
 * TOPIC  Unit testing pure functions and an external store.
 * SEE    apps/portal/src/features/learn/lib/
 */
import { describe, expect, it, vi } from 'vitest';
import { splitLines, tokenize } from '../lib/highlight.ts';
import { lessonPath, neighbours, searchLessons } from '../lib/lesson-utils.ts';
import { createProgressStore } from '../lib/progress.ts';
import type { Lesson } from '../types.ts';

const Empty = () => null;
const make = (id: Lesson['id'], track: Lesson['track'], title: string, summary = ''): Lesson => ({
  id,
  track,
  title,
  summary,
  explanation: Empty,
  demo: Empty,
  sourceLinks: [],
  questions: [],
});

describe('tokenize', () => {
  it('finds keywords, strings, comments, numbers, types and calls', () => {
    const kinds = tokenize("const x: Customer = load('a'); // hi\nlet n = 42;")
      .filter((t) => t.text.trim())
      .map((t) => `${t.kind}:${t.text}`);
    expect(kinds).toEqual(
      expect.arrayContaining([
        'keyword:const',
        'type:Customer',
        'function:load',
        "string:'a'",
        'comment:// hi',
        'number:42',
      ]),
    );
  });
  it('treats # as a comment only in bash', () => {
    expect(tokenize('# hello', 'bash')[0]?.kind).toBe('comment');
    expect(tokenize('#private', 'ts')[0]?.kind).not.toBe('comment');
  });
  it('keeps every character (round trip) and splits lines', () => {
    const code = 'type A<T> = T extends string ? `x${T}` : never;\n\nconst y = 1;';
    expect(
      tokenize(code)
        .map((t) => t.text)
        .join(''),
    ).toBe(code);
    expect(splitLines(tokenize(code))).toHaveLength(3);
  });
});

describe('lesson utils', () => {
  const lessons = [
    make('react-internals/a', 'react-internals', 'Fiber', 'units of work'),
    make('react-internals/b', 'react-internals', 'useMemo and memo'),
    make('typescript/c', 'typescript', 'Conditional types', 'infer'),
  ];
  it('builds lesson URLs', () => {
    expect(lessonPath('typescript/c')).toBe('/learn/typescript/c');
  });
  it('matches every word, case-insensitive, across title, summary and track', () => {
    expect(searchLessons(lessons, 'MEMO').map((l) => l.id)).toEqual(['react-internals/b']);
    expect(searchLessons(lessons, 'typescript infer').map((l) => l.id)).toEqual(['typescript/c']);
    expect(searchLessons(lessons, '  ')).toHaveLength(3);
    expect(searchLessons(lessons, 'nothing-here')).toEqual([]);
  });
  it('finds previous and next lessons', () => {
    expect(neighbours(lessons, 'react-internals/b')).toEqual({ previous: lessons[0], next: lessons[2] });
    expect(neighbours(lessons, 'react-internals/a').previous).toBeUndefined();
    expect(neighbours(lessons, 'missing')).toEqual({});
  });
});

describe('progress store', () => {
  it('saves, notifies and keeps the snapshot stable while nothing changes', () => {
    const store = createProgressStore(window.localStorage, 'test.progress');
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first); // same object: required by useSyncExternalStore
    store.setDone('typescript/c', true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().has('typescript/c')).toBe(true);
    expect(window.localStorage.getItem('test.progress')).toBe('["typescript/c"]');
    store.setDone('typescript/c', false);
    expect(store.getSnapshot().size).toBe(0);
    unsubscribe();
  });
  it('ignores broken or foreign data in storage', () => {
    window.localStorage.setItem('test.bad', '{not json');
    expect(createProgressStore(window.localStorage, 'test.bad').getSnapshot().size).toBe(0);
    window.localStorage.setItem('test.mixed', JSON.stringify(['a/b', 3, null]));
    expect([...createProgressStore(window.localStorage, 'test.mixed').getSnapshot()]).toEqual(['a/b']);
  });
  it('works without storage', () => {
    const store = createProgressStore(null);
    store.setDone('x/y', true);
    expect(store.getSnapshot().size).toBe(0);
  });
});

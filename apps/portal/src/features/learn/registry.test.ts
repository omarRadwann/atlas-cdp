/**
 * WHAT   Tests for the lesson registry rules (id prefix, uniqueness, order).
 * TOPIC  Testing conventions that keep parallel work safe.
 */
import { describe, expect, it } from 'vitest';
import { sortLessons } from './registry.ts';
import type { Lesson } from './types.ts';

const Empty = () => null;
const lesson = (id: Lesson['id'], track: Lesson['track'], order?: number): Lesson => ({
  id,
  track,
  title: id,
  summary: '',
  explanation: Empty,
  demo: Empty,
  sourceLinks: [],
  questions: [],
  ...(order === undefined ? {} : { order }),
});

describe('sortLessons', () => {
  it('sorts by track order, then by order', () => {
    const sorted = sortLessons([
      lesson('typescript/b', 'typescript', 2),
      lesson('react-internals/a', 'react-internals'),
      lesson('typescript/a', 'typescript', 1),
    ]);
    expect(sorted.map((l) => l.id)).toEqual(['react-internals/a', 'typescript/a', 'typescript/b']);
  });
  it('rejects an id that does not start with its track, and duplicates', () => {
    expect(() => sortLessons([lesson('typescript/x', 'state')])).toThrow(/must start with/);
    expect(() => sortLessons([lesson('state/x', 'state'), lesson('state/x', 'state')])).toThrow(/Duplicate/);
  });
});

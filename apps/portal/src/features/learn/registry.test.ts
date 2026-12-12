/**
 * WHAT   Tests for the lesson registry rules (id prefix, uniqueness, order), and for the light
 *        index: the metadata the build extracts must equal the real lesson objects.
 * TOPIC  Testing conventions that keep parallel work safe; guarding a build step against drift.
 */
import { describe, expect, it } from 'vitest';
import { lessons, loadAllLessons, loadLesson, sortLessons } from './registry.ts';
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

describe('lesson index (metadata only) and lazy loading', () => {
  it('matches the full lessons field by field, in the same order', async () => {
    const full = await loadAllLessons();
    expect(lessons.length).toBeGreaterThan(70);
    // WHY: the index is read from the source code at build time. If a lesson computed its title
    // instead of writing it, or the plugin misread a field, this comparison fails.
    expect(lessons).toEqual(
      full.map(({ id, track, title, summary, order }) => ({
        id,
        track,
        title,
        summary,
        ...(order === undefined ? {} : { order }),
      })),
    );
  });

  it('holds no components in the index', () => {
    for (const lesson of lessons) expect(Object.keys(lesson).sort()).not.toContain('demo');
  });

  it('returns the same promise for the same id (needed by React use())', () => {
    const first = lessons[0];
    if (!first) throw new Error('no lessons');
    expect(loadLesson(first.id)).toBe(loadLesson(first.id));
  });

  it('rejects an unknown id', async () => {
    await expect(loadLesson('state/does-not-exist')).rejects.toThrow(/Unknown lesson/);
  });
});

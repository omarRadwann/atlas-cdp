/**
 * WHAT   Pure helpers for the Learn pages: lesson URLs, search, and previous/next lessons.
 * WHY    Keeping this logic out of components makes it easy to unit test and reuse.
 * TOPIC  Pure functions; template literal types for URLs.
 * HOW    A lesson id is `<track>/<slug>`, so the lesson URL is simply `/learn/<id>`.
 *        Search matches every word of the query against title, summary, track and id.
 * TRADE-OFF  A simple "every word is a substring" search instead of fuzzy ranking: predictable,
 *        and the list is small (tens of lessons).
 * SAY IT "Business logic in pure functions; components only wire it to the screen."
 * SEE    apps/portal/src/features/learn/__tests__/lesson-utils.test.ts
 */
import type { Lesson, LessonId } from '../types.ts';

/**
 * The URL path of a lesson.
 * @example lessonPath('typescript/branded-types') // '/learn/typescript/branded-types'
 */
export function lessonPath(id: LessonId): `/learn/${LessonId}` {
  return `/learn/${id}`;
}

/**
 * Returns the lessons that match every word in `query` (case-insensitive).
 * @example searchLessons(lessons, 'use memo')
 */
export function searchLessons(lessons: readonly Lesson[], query: string): Lesson[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...lessons];
  return lessons.filter((lesson) => {
    const haystack = `${lesson.title} ${lesson.summary} ${lesson.track} ${lesson.id}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * The lessons before and after `id` in display order (across tracks).
 * @example const { previous, next } = neighbours(lessons, 'react-internals/batching');
 */
export function neighbours(lessons: readonly Lesson[], id: string): { previous?: Lesson; next?: Lesson } {
  const index = lessons.findIndex((lesson) => lesson.id === id);
  if (index === -1) return {};
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  return { ...(previous ? { previous } : {}), ...(next ? { next } : {}) };
}

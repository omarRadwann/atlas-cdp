/**
 * WHAT   Finds every lesson file and returns the lessons sorted by track and order.
 * WHY    Lesson writers add files only; no shared list is edited (parallel Stage 2 work).
 * TOPIC  Vite `import.meta.glob` self-registration; validation of conventions.
 * HOW    Every `lessons/<track>/<slug>.lesson.tsx` default-exports a lesson made with
 *        `defineLesson`. We check that the id starts with the track and that ids are unique.
 * SEE    apps/portal/src/features/learn/types.ts
 * TRADE-OFF  Eager glob loads every lesson with the Learn chunk; lazy globs would split lessons further.
 * SAY IT "Lessons register themselves by file name; the registry only validates and sorts."
 */
import { TRACKS, type Lesson, type LessonModule, type Track } from './types.ts';

const modules = import.meta.glob<LessonModule>('./lessons/**/*.lesson.tsx', { eager: true });

/**
 * Validates and sorts lessons (exported for tests).
 * @example sortLessons(Object.values(modules).map((m) => m.default))
 */
export function sortLessons(lessons: readonly Lesson[]): Lesson[] {
  const seen = new Set<string>();
  for (const lesson of lessons) {
    if (!lesson.id.startsWith(`${lesson.track}/`))
      throw new Error(`Lesson ${lesson.id} must start with "${lesson.track}/"`);
    if (seen.has(lesson.id)) throw new Error(`Duplicate lesson id ${lesson.id}`);
    seen.add(lesson.id);
  }
  return [...lessons].sort(
    (a, b) =>
      TRACKS.indexOf(a.track) - TRACKS.indexOf(b.track) ||
      (a.order ?? 100) - (b.order ?? 100) ||
      a.title.localeCompare(b.title),
  );
}

/** All lessons in display order. */
export const lessons: readonly Lesson[] = sortLessons(Object.values(modules).map((m) => m.default));

/** Lessons of one track. @example lessonsByTrack('typescript') */
export function lessonsByTrack(track: Track): Lesson[] {
  return lessons.filter((lesson) => lesson.track === track);
}

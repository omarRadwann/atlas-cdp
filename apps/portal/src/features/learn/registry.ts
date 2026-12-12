/**
 * WHAT   The lesson registry: a light, sorted index of every lesson (metadata only), and loaders
 *        that fetch one full lesson (explanation, demo, questions) when it is opened.
 * WHY    Lesson writers add files only; no shared list is edited (parallel Stage 2 work).
 *        The first version imported every lesson eagerly: one 1.5 MB chunk (412 kB gzip) for the
 *        Learn home page, which only shows titles. Now the index is tiny and each lesson is a
 *        separate chunk that loads on demand.
 * TOPIC  Vite `import.meta.glob`: an eager glob with a `query` (metadata) next to a lazy glob
 *        (code splitting per file); a promise cache for React 19 `use()`; validating conventions.
 * HOW    - `metaModules`: every `lessons/<track>/<slug>.lesson.tsx` with `?lesson-meta`. A build
 *          plugin (scripts/lesson-meta-plugin.ts) turns that into `{ id, track, title, summary, order }`.
 *        - `loaders`: the same files as lazy imports; Vite makes one chunk per lesson.
 *        - Both globs use the same keys (the file path), so an id maps to its loader.
 *        - `loadLesson(id)` caches the promise, so `use(loadLesson(id))` gets the SAME promise on
 *          every render (a new promise per render would suspend forever).
 *        - `getLoadedLesson(id)` reads a lesson that already arrived (no suspend), and
 *          `prefetchLesson(id)` warms the next lesson while the reader is busy.
 * TRADE-OFF  Opening a lesson now costs one small request (a spinner for a moment on slow
 *        networks). The alternative, one chunk per track, loads fewer files but up to 10 times
 *        more code than the lesson needs.
 * SAY IT "The index is light metadata; each lesson's code is its own lazy chunk."
 * SEE    apps/portal/src/features/learn/types.ts, apps/portal/scripts/lesson-meta-plugin.ts,
 *        apps/portal/src/features/learn/pages/LessonPage.tsx, learn/performance/code-splitting
 */
import { TRACKS, type Lesson, type LessonMeta, type LessonModule, type Track } from './types.ts';

// PITFALL: the generic only tells TypeScript the shape; the plugin builds the value. The registry
// test compares this metadata with the real lesson objects, so a wrong shape fails CI.
const metaModules = import.meta.glob<LessonMeta>('./lessons/**/*.lesson.tsx', {
  query: '?lesson-meta',
  import: 'default',
  eager: true,
});
const loaders = import.meta.glob<LessonModule>('./lessons/**/*.lesson.tsx');

/**
 * Validates and sorts lessons (exported for tests). Works on metadata or on full lessons.
 * @example sortLessons(Object.values(metaModules))
 */
export function sortLessons<L extends LessonMeta>(lessons: readonly L[]): L[] {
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

/** Lesson id -> the loader of its file. */
const loaderById = new Map<string, () => Promise<LessonModule>>();
for (const [path, meta] of Object.entries(metaModules)) {
  const loader = loaders[path];
  if (loader) loaderById.set(meta.id, loader);
}

/** Every lesson's metadata in display order. Light: no explanation or demo code. */
export const lessons: readonly LessonMeta[] = sortLessons(Object.values(metaModules));

/** Lessons of one track (metadata). @example lessonsByTrack('typescript') */
export function lessonsByTrack(track: Track): LessonMeta[] {
  return lessons.filter((lesson) => lesson.track === track);
}

const cache = new Map<string, Promise<Lesson>>();
/** Lessons whose chunk has arrived, for a synchronous read (no Suspense needed). */
const loaded = new Map<string, Lesson>();

/**
 * The full lesson if its chunk has already loaded, else undefined.
 * @example const ready = getLoadedLesson('state/zustand') ?? use(loadLesson('state/zustand'));
 */
export function getLoadedLesson(id: string): Lesson | undefined {
  return loaded.get(id);
}

/**
 * Starts loading a lesson without waiting (for example the next lesson), and ignores errors:
 * if the prefetch fails, opening the lesson later simply tries again.
 * @example prefetchLesson('react-internals/batching');
 */
export function prefetchLesson(id: string): void {
  loadLesson(id).catch(() => undefined);
}

/**
 * Loads one full lesson (its chunk) by id. The same id always returns the same promise.
 * WHY the cache: React's `use(promise)` needs a stable promise across renders.
 * @example const lesson = use(loadLesson('typescript/branded-types'));
 */
export function loadLesson(id: string): Promise<Lesson> {
  const cached = cache.get(id);
  if (cached) return cached;
  const loader = loaderById.get(id);
  const promise = loader
    ? loader().then((module) => {
        loaded.set(id, module.default);
        return module.default;
      })
    : Promise.reject(new Error(`Unknown lesson ${id}`));
  cache.set(id, promise);
  // PITFALL: a failed chunk download (for example offline) must not stay cached forever.
  void promise.catch(() => cache.delete(id));
  return promise;
}

/**
 * Loads every full lesson, in display order. For tests and checks, not for pages.
 * @example const all = await loadAllLessons();
 */
export async function loadAllLessons(): Promise<Lesson[]> {
  return sortLessons(await Promise.all(lessons.map((lesson) => loadLesson(lesson.id))));
}

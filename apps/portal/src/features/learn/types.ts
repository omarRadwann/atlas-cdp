/**
 * WHAT   The `Lesson` type: the shape of every Learn lesson (TEACHING-STANDARD section 4).
 * WHY    Two Stage 2 builders write lessons in parallel (2F and 2G). They share only this type,
 *        so it is defined in Stage 1 and must stay stable.
 * TOPIC  Advanced TypeScript: template literal types, `as const` tuples, `const` type
 *        parameters, and a generic identity helper that checks a value.
 * HOW    A lesson id is `<track>/<slug>`, e.g. 'react-internals/reconciliation'. The type
 *        `LessonId<T>` ties the id prefix to the track, so a lesson filed under the wrong
 *        track does not compile when written with `defineLesson`.
 *        `explanation` and `demo` are components: the explanation is JSX (or MDX compiled to
 *        a component); the demo is a live, interactive component the reader can change.
 *        `sourceLinks` point at real files in this repo ("View source").
 * TRADE-OFF  Components instead of strings make lessons heavier to load, so each lesson is its
 *        own lazy chunk, and lists use only `LessonMeta`.
 * SAY IT "A template literal type ties the lesson id to its track at compile time."
 * SEE    apps/portal/src/features/learn/registry.ts, docs/TEACHING-STANDARD.md
 */
import type { ComponentType } from 'react';

export const TRACKS = [
  'react-internals',
  'typescript',
  'state',
  'performance',
  'patterns',
  'solid',
  'react-flow',
  'design-system',
  'testing',
  'realtime',
] as const;
export type Track = (typeof TRACKS)[number];

/** `<track>/<slug>`, for example 'typescript/branded-types'. */
export type LessonId<T extends Track = Track> = `${T}/${string}`;

export interface SourceLink {
  /** Repo-relative path, e.g. 'packages/domain/src/history/history.ts'. */
  readonly path: string;
  /** What to look at in that file. */
  readonly note: string;
}

export interface LessonQuestion {
  /** The interview question. */
  readonly q: string;
  /** Model answer in simple English (4-6 sentences). */
  readonly a: string;
  /** One-line "pocket" version. */
  readonly pocket?: string;
}

export interface Lesson<T extends Track = Track> {
  readonly id: LessonId<T>;
  readonly title: string;
  readonly track: T;
  /** One or two sentences shown in lists and search. */
  readonly summary: string;
  /** The written lesson (JSX or an MDX component). */
  readonly explanation: ComponentType;
  /** A live demo the reader can change and observe. Required: text alone is not a lesson. */
  readonly demo: ComponentType;
  readonly sourceLinks: readonly SourceLink[];
  readonly questions: readonly LessonQuestion[];
  /** Sort order inside the track (lower first). Default 100. */
  readonly order?: number;
  /**
   * Optional (added in 2F): the one sentence to say in an interview. The lesson page shows it
   * in a "Say it in the interview" box under the explanation.
   */
  readonly sayIt?: string;
}

/**
 * Type-checks a lesson; the `const` type parameter keeps the literal track so the id prefix is checked.
 * @example
 * export default defineLesson({
 *   id: 'typescript/branded-types', track: 'typescript', title: 'Branded types', summary: '...',
 *   explanation: Explanation, demo: Demo, sourceLinks: [...], questions: [...],
 * });
 */
export function defineLesson<const T extends Track>(lesson: Lesson<T>): Lesson<T> {
  return lesson;
}

/**
 * The light part of a lesson: what lists, search, the sidebar and prev/next need.
 * WHY a separate type: the index loads these fields for every lesson up front (a few kB), and the
 * heavy fields (explanation, demo, questions) load only when a lesson is opened.
 * The build reads them from each lesson file (apps/portal/scripts/lesson-meta-plugin.ts), so in a
 * lesson they must be plain literals.
 */
export type LessonMeta = Pick<Lesson, 'id' | 'track' | 'title' | 'summary' | 'order'>;

/** The module shape of a `*.lesson.tsx` file. */
export interface LessonModule {
  readonly default: Lesson;
}

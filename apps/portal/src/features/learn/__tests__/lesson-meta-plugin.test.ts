/**
 * WHAT   Tests for `extractLessonMeta`, the build step that reads a lesson's id, track, title,
 *        summary and order from its source code.
 * WHY    The Learn index depends on it. A lesson that computes its title must fail loudly at
 *        build time, not show "undefined" in the sidebar.
 * TOPIC  Testing a build tool as a pure function (source text in, data out).
 * HOW    Feed small lesson sources as strings; no files, no Vite.
 * SAY IT "Build steps are code: give them unit tests like any other function."
 * SEE    apps/portal/scripts/lesson-meta-plugin.ts, ../registry.ts
 */
import { describe, expect, it } from 'vitest';
import { extractLessonMeta } from '../../../../scripts/lesson-meta-plugin.ts';

const source = (fields: string) => `
import { defineLesson } from '../../types.ts';
function Demo() { return null; }
export default defineLesson({
  ${fields}
  explanation: Demo,
  demo: Demo,
  sourceLinks: [],
  questions: [],
});
`;

describe('extractLessonMeta', () => {
  it('reads literal fields, including multi-line strings and no-substitution templates', () => {
    const meta = extractLessonMeta(
      source(`id: 'state/zustand', track: 'state', order: 3, title: \`Zustand\`,
  summary:
    'A small store with selectors.',`),
      'zustand.lesson.tsx',
    );
    expect(meta).toEqual({
      id: 'state/zustand',
      track: 'state',
      order: 3,
      title: 'Zustand',
      summary: 'A small store with selectors.',
    });
  });

  it('leaves order out when the lesson has none', () => {
    const meta = extractLessonMeta(source(`id: 'state/a', track: 'state', title: 'A', summary: 'S',`), 'a.lesson.tsx');
    expect(meta).not.toHaveProperty('order');
  });

  it('fails for a computed title, a missing field, or no defineLesson export', () => {
    expect(() =>
      extractLessonMeta(source(`id: 'state/a', track: 'state', title: 'A' + '!', summary: 'S',`), 'a.lesson.tsx'),
    ).toThrow(/"title" must be a plain string/);
    expect(() => extractLessonMeta(source(`id: 'state/a', track: 'state', title: 'A',`), 'a.lesson.tsx')).toThrow(
      /has no "summary"/,
    );
    expect(() => extractLessonMeta('export default {};', 'a.lesson.tsx')).toThrow(/defineLesson/);
  });
});

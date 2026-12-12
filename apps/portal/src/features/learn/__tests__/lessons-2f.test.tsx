/**
 * WHAT   Contract tests for the 2F tracks (React internals, Advanced TypeScript, React Flow,
 *        Design system): every lesson follows the teaching standard, every "View source" path
 *        exists, and the React internals and design system lessons render with their demos.
 * WHY    A lesson with a broken demo or a dead source link is worse than no lesson.
 * TOPIC  Contract testing over a registry; rendering many components in a loop.
 * HOW    Reads the real registry. Paths are checked on disk from the repo root.
 *        (TypeScript and React Flow demos have their own interaction tests in their folders.)
 * SEE    docs/TEACHING-STANDARD.md section 4
 */
import { render, screen } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { createTestContext, providersWrapper } from '@/shared/test/render.tsx';
import { loadAllLessons } from '../registry.ts';
import type { Track } from '../types.ts';

/** Walks up from the working directory to the folder with pnpm-workspace.yaml. */
function findRepoRoot(start: string): string {
  let dir = start;
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error('repo root not found');
    dir = parent;
  }
  return dir;
}
const REPO_ROOT = findRepoRoot(process.cwd());
const MINIMUM: Partial<Record<Track, number>> = {
  'react-internals': 12,
  typescript: 10,
  'react-flow': 6,
  'design-system': 5,
};
// WHY top-level await: `it.each` needs the full lessons (questions, demos) while tests are collected,
// and the registry loads full lessons lazily (one chunk each).
const lessons = await loadAllLessons();
const OWN = lessons.filter((lesson) => lesson.track in MINIMUM);

describe('2F lesson contract', () => {
  it('has at least the required lessons per track', () => {
    for (const [track, min] of Object.entries(MINIMUM)) {
      expect(OWN.filter((l) => l.track === track).length, track).toBeGreaterThanOrEqual(min);
    }
  });

  it.each(OWN.map((l) => [l.id, l] as const))('%s follows the teaching standard', (_id, lesson) => {
    expect(lesson.summary.length).toBeGreaterThan(30);
    expect(lesson.sayIt?.length ?? 0).toBeGreaterThan(30);
    expect(lesson.questions.length).toBeGreaterThanOrEqual(3);
    for (const question of lesson.questions) {
      expect(question.a.length, question.q).toBeGreaterThan(150);
      expect(question.pocket, question.q).toBeTruthy();
    }
    expect(lesson.sourceLinks.length).toBeGreaterThan(0);
    for (const link of lesson.sourceLinks) {
      expect(existsSync(join(REPO_ROOT, link.path)), `${lesson.id} -> ${link.path}`).toBe(true);
    }
  });
});

describe('2F lessons render', () => {
  const renderable = OWN.filter((l) => l.track === 'react-internals' || l.track === 'design-system');
  it.each(renderable.map((l) => [l.id, l] as const))('%s renders its explanation and demo', async (_id, lesson) => {
    const Explanation = lesson.explanation;
    const Demo = lesson.demo;
    render(
      <>
        <Explanation />
        <Suspense fallback="loading">
          <Demo />
        </Suspense>
      </>,
      { wrapper: providersWrapper(createTestContext()) },
    );
    // Every demo offers at least one control the reader can use.
    expect((await screen.findAllByRole('button')).length).toBeGreaterThan(0);
  });
});

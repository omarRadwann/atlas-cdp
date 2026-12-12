/**
 * WHAT   Checks that every lesson's "View source" link points at a real file in this repo, and
 *        that the links go to the public GitHub repository.
 * WHY    Files move (Stage 3 moved several shared hooks). A broken link in a lesson is a broken
 *        promise to the reader; this test fails the build instead.
 * TOPIC  Data-driven tests; testing content, not only code.
 * HOW    Load every lesson through the real registry, resolve each `sourceLinks` path from the
 *        repo root and check it exists with `node:fs`.
 * TRADE-OFF  It reads the disk, so it is a Node-only test; that is fine for Vitest.
 * SAY IT "Links in docs are code too: test them."
 * SEE    apps/portal/src/features/learn/config.ts, apps/portal/src/features/learn/components/SourceLink.tsx
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SOURCE_BASE_URL } from '../config.ts';
import { loadAllLessons } from '../registry.ts';

/** The repo root: the nearest folder up from the working directory with pnpm-workspace.yaml. */
function findRepoRoot(): string {
  // WHY not import.meta.url: under jsdom it is not a file: URL.
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml')) && dirname(dir) !== dir) dir = dirname(dir);
  return dir;
}

const repoRoot = findRepoRoot();

describe('lesson source links', () => {
  it('uses the public repository URL', () => {
    expect(SOURCE_BASE_URL).toBe('https://github.com/omarRadwann/atlas-cdp/blob/main/');
  });

  it('points every link at a real file', async () => {
    // The index has no source links; load the full lessons (each is a lazy chunk in the app).
    const lessons = await loadAllLessons();
    const missing = lessons.flatMap((lesson) =>
      lesson.sourceLinks
        .filter((link) => !existsSync(join(repoRoot, link.path.replace(/[#?].*$/, ''))))
        .map((link) => `${lesson.id}: ${link.path}`),
    );
    expect(lessons.length).toBeGreaterThan(70);
    expect(missing).toEqual([]);
  });
});

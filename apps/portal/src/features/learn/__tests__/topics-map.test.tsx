/**
 * WHAT   Tests for the topics map: the data points at real lessons, files and routes, and the
 *        page renders one card per line with working links and no axe violations.
 * WHY    The map is a promise ("this file shows X"). Renames must fail the build, not the reader.
 * TOPIC  Data-driven tests; integration test of a page with the real registry.
 * HOW    Check lesson ids against the registry and file paths with node:fs from the repo root,
 *        then render the page with the shared test helper and run axe.
 * TRADE-OFF  The file check cannot tell if a file still shows the topic; that needs review.
 * SAY IT "Docs that point at code get a test, like code does."
 * SEE    apps/portal/src/features/learn/topics-map.ts, apps/portal/src/features/learn/pages/TopicsMapPage.tsx
 */
import { screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';
import { lessons } from '../registry.ts';
import { TOPICS_MAP } from '../topics-map.ts';

function findRepoRoot(): string {
  // WHY process.cwd and not import.meta.url: under jsdom import.meta.url is not a file: URL.
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml')) && dirname(dir) !== dir) dir = dirname(dir);
  return dir;
}

const FEATURE_ROOTS = ['/', '/customers', '/identity', '/segments', '/pipelines', '/live', '/copilot', '/learn'];

describe('topics map data', () => {
  it('covers the eleven job-description lines with unique ids', () => {
    expect(TOPICS_MAP).toHaveLength(11);
    expect(new Set(TOPICS_MAP.map((entry) => entry.id)).size).toBe(TOPICS_MAP.length);
  });

  it('points only at real lessons, files and app routes', () => {
    const ids = new Set(lessons.map((lesson) => lesson.id));
    const root = findRepoRoot();
    const problems = TOPICS_MAP.flatMap((entry) => [
      ...entry.lessons.filter((id) => !ids.has(id)).map((id) => `${entry.id}: lesson ${id}`),
      ...entry.files.filter((path) => !existsSync(join(root, path))).map((path) => `${entry.id}: file ${path}`),
      ...entry.screens
        .filter((s) => !FEATURE_ROOTS.some((r) => s.to === r || s.to.startsWith(`${r === '/' ? '' : r}/`)))
        .map((s) => `${entry.id}: route ${s.to}`),
    ]);
    expect(problems).toEqual([]);
  });
});

describe('TopicsMapPage', () => {
  it('opens from the Learn nav, renders a card per line with links and passes axe', async () => {
    const { user, router } = await renderWithProviders({ route: '/learn', role: 'viewer' });
    await user.click(await screen.findByRole('link', { name: 'Topics map' }));
    // The route is lazy: wait for its heading, then check the URL.
    expect(await screen.findByRole('heading', { level: 1, name: 'Topics map' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/topics');
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(TOPICS_MAP.length);
    const reactFlow = screen.getByRole('article', { name: 'Node-based UIs (React Flow)' });
    expect(within(reactFlow).getByRole('link', { name: 'Pipelines' })).toHaveAttribute('href', '/pipelines');
    const [first] = cards;
    if (!first) throw new Error('no cards');
    expect(within(first).getAllByRole('link').length).toBeGreaterThan(3);
    // WHY colour contrast off: jsdom cannot compute styles; Playwright checks contrast.
    const results = await axe.run(screen.getByRole('main'), { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});

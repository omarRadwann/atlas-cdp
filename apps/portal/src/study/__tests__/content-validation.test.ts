/**
 * WHAT   Checks every real Study content file against the code: routes exist in the router, files
 *        exist on disk, API paths exist in the mock server, and each page has enough content.
 * WHY    Study notes rot when code moves. This test fails the moment a note points at a file,
 *        route or endpoint that is gone, so the panel never teaches something false.
 * TOPIC  Content as typed data, checked by tests; walking a route tree; reading MSW handler info.
 * HOW    - Routes: walk `createAppRoutes(features)` and join paths. A content pattern is real when
 *          it has the same shape as a real route (':customerId' = ':id') or React Router's
 *          matchPath accepts a sample URL made from it ('/copilot' fits '/copilot/*').
 *        - Files: `existsSync` from the repo root.
 *        - API: every `HttpHandler` in `@atlas/mock-server` gives `info.method` and `info.path`
 *          ('*\/api/customers/:id'); a note path matches when each segment is equal, or the
 *          handler segment is a param.
 *        Each failure message names the page id and the exact value, so it is easy to fix.
 * TRADE-OFF  It runs over real content, so it fails while content is being written. That is the point.
 * SAY IT "Typed content plus a validation test keeps the docs honest as the code changes."
 * SEE    apps/portal/src/study/study-content.ts, apps/portal/src/study/content/types.ts
 */
import { handlers } from '@atlas/mock-server';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HttpHandler } from 'msw';
import { matchPath, type RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import { features } from '@/app/features/registry.ts';
import { createAppRoutes } from '@/app/router.tsx';
import { contentFiles, contentModules, studyPages } from '../study-content.ts';

/** The repo root: the nearest folder up from the working directory with pnpm-workspace.yaml. */
function findRepoRoot(): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml')) && dirname(dir) !== dir) dir = dirname(dir);
  return dir;
}
const REPO_ROOT = findRepoRoot();

/** Pages that may honestly make no API request of their own. */
const MAY_HAVE_NO_REQUESTS = new Set(['overview', 'home', 'copilot', 'learn-home', 'learn-topics', 'learn-lesson']);

/** The content files we expect (the content agents' list). */
const EXPECTED_FILES = [
  'overview',
  'app-start',
  'customers',
  'identity',
  'segments',
  'copilot',
  'pipelines',
  'live',
  'learn',
];

/** '/customers/:customerId' -> '/customers/:' (param names do not matter). */
function shape(path: string): string {
  const parts = path
    .split('/')
    .filter(Boolean)
    .map((part) => (part.startsWith(':') ? ':' : part));
  return `/${parts.join('/')}`;
}

/** Every full path in a route tree. */
function collectPaths(routes: readonly RouteObject[], parent = ''): string[] {
  const result: string[] = [];
  for (const route of routes) {
    const here = route.path === undefined ? parent : `${parent.replace(/\/$/, '')}/${route.path.replace(/^\//, '')}`;
    // Layout routes (no path, not index) only pass their children through.
    if (route.index || route.path !== undefined) result.push(here || '/');
    if (route.children) result.push(...collectPaths(route.children, here));
  }
  return result;
}

const appPatterns = [...new Set(collectPaths(createAppRoutes(features)))].filter((path) => path !== '/*');

/**
 * Does a content pattern match a real route? We turn it into a sample URL ('/customers/:id' ->
 * '/customers/x1') and ask React Router's matchPath against every real pattern (the catch-all 404
 * route is left out). Also accept the same shape, so '/a/:id' equals '/a/:customerId'.
 */
function routeExists(pattern: string): boolean {
  const sample = pattern.replace(/:[^/]+/g, 'x1').replace(/\/\*$/, '') || '/';
  return appPatterns.some(
    (real) => shape(real) === shape(pattern) || matchPath({ path: real, end: true }, sample) !== null,
  );
}

interface ApiRoute {
  method: string;
  segments: string[];
}

const apiRoutes: ApiRoute[] = handlers.flatMap((handler): ApiRoute[] => {
  if (!(handler instanceof HttpHandler)) return [];
  const { method, path } = handler.info;
  if (typeof method !== 'string' || typeof path !== 'string') return [];
  const index = path.indexOf('/api/');
  if (index === -1) return [];
  return [
    {
      method: method.toUpperCase(),
      segments: path
        .slice(index + 4)
        .split('/')
        .filter(Boolean),
    },
  ];
});

function apiExists(method: string, path: string): boolean {
  const segments = (path.split('?')[0] ?? '').split('/').filter(Boolean);
  return apiRoutes.some(
    (route) =>
      (route.method === method || route.method === 'ALL') &&
      route.segments.length === segments.length &&
      route.segments.every((part, i) => {
        const mine = segments[i] ?? '';
        if (part.startsWith(':') || part === '*') return true;
        return part === mine;
      }),
  );
}

describe('Study content files', () => {
  it('exist and each exports a `pages` array', () => {
    const found = contentFiles.map((file) => /content\/([^/]+)\.ts$/.exec(file)?.[1] ?? file);
    const missing = EXPECTED_FILES.filter((name) => !found.includes(name));
    const noPages = Object.entries(contentModules)
      .filter(([, mod]) => !Array.isArray(mod.pages))
      .map(([file]) => file);
    expect({ missing, noPages }).toEqual({ missing: [], noPages: [] });
  });

  it('have unique page ids and unique "Try it" step ids per page', () => {
    const ids = studyPages.map((p) => p.id);
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
    const stepDuplicates = studyPages.flatMap((p) => {
      const steps = p.tryIt.map((s) => s.id);
      return steps.filter((id, i) => steps.indexOf(id) !== i).map((id) => `${p.id}: ${id}`);
    });
    expect({ duplicates, stepDuplicates }).toEqual({ duplicates: [], stepDuplicates: [] });
  });

  it('has exactly one fallback page (id "overview", routes [])', () => {
    expect(studyPages.filter((p) => p.routes.length === 0).map((p) => p.id)).toEqual(['overview']);
  });

  it('only uses route patterns that exist in the app router', () => {
    const bad = studyPages.flatMap((p) =>
      p.routes.filter((route) => !routeExists(route)).map((route) => `${p.id}: ${route}`),
    );
    expect(bad, `known app routes: ${appPatterns.join(', ')}`).toEqual([]);
  });

  it('only points at files that exist on disk', () => {
    const bad = studyPages.flatMap((p) => {
      const paths = [
        ...p.screen.map((s) => s.file),
        ...p.patterns.map((s) => s.file),
        ...p.files.map((f) => f.path),
        p.walkthrough,
      ];
      return paths.filter((path) => !existsSync(join(REPO_ROOT, path))).map((path) => `${p.id}: ${path}`);
    });
    expect(bad).toEqual([]);
  });

  it('only explains API requests the mock server really handles', () => {
    const bad = studyPages.flatMap((p) =>
      p.requests
        .filter((n) => n.method !== 'WS' && !apiExists(n.method, n.path))
        .map((n) => `${p.id}: ${n.method} ${n.path}`),
    );
    expect(bad).toEqual([]);
  });

  it('gives every page at least 3 "Try it" steps, 3 interview questions and (most pages) 1 request', () => {
    const bad = studyPages.flatMap((p) => {
      const problems: string[] = [];
      if (p.tryIt.length < 3) problems.push(`${p.id}: ${p.tryIt.length} tryIt (need 3)`);
      if (p.sayIt.length < 3) problems.push(`${p.id}: ${p.sayIt.length} sayIt (need 3)`);
      if (p.requests.length < 1 && !MAY_HAVE_NO_REQUESTS.has(p.id)) problems.push(`${p.id}: no requests`);
      return problems;
    });
    expect(bad).toEqual([]);
  });
});

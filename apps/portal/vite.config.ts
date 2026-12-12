/**
 * WHAT   Vite (and Vitest) configuration for the portal.
 * WHY    The site is served from GitHub Pages under `/atlas-cdp/`, must split heavy libraries
 *        into their own files, and must be testable with the same settings.
 * TOPIC  Build tooling: base path, aliases, code splitting, bundle analysis.
 * HOW    `base: '/atlas-cdp/'` prefixes every asset URL; the router and MSW read it from
 *        `import.meta.env.BASE_URL`.
 *        Vite 8 bundles with Rolldown: `codeSplitting.groups` puts React Flow, ECharts and the
 *        d3 force code into named chunks that load only with the features that import them.
 *        `vite build --mode analyze` writes `stats.html` (treemap of the bundle).
 *        `lessonMetaPlugin` lets the Learn index import only lesson metadata, so each lesson's
 *        code is its own lazy chunk (scripts/lesson-meta-plugin.ts).
 * TRADE-OFF  Named chunks add a few requests but keep the first load small and cache well.
 * SAY IT "Heavy libraries live in their own chunks and load only on the route that needs them."
 * SEE    learn/performance/code-splitting
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig } from 'vitest/config';
import type { Connect, Plugin } from 'vite';
import { lessonMetaPlugin } from './scripts/lesson-meta-plugin.ts';

/**
 * Redirects `/atlas-cdp` to `/atlas-cdp/` on the dev and preview servers.
 * PITFALL: the router's Home URL is `/atlas-cdp` (no trailing slash). Vite only serves the app
 * under the base WITH the slash, so reloading Home in dev showed Vite's "did you mean" page.
 * GitHub Pages already adds the slash itself, so this only changes local servers.
 * @example GET /atlas-cdp?x=1  ->  302 Location: /atlas-cdp/?x=1
 */
function baseSlashRedirect(base: string): Plugin {
  const bare = base.replace(/\/$/, '');
  const redirect: Connect.NextHandleFunction = (req, res, next) => {
    const [path = '', query] = (req.url ?? '').split('?');
    if (path !== bare) {
      next();
      return;
    }
    res.statusCode = 302;
    res.setHeader('Location', `${base}${query === undefined ? '' : `?${query}`}`);
    res.end();
  };
  return {
    name: 'atlas:base-slash-redirect',
    configureServer(server) {
      server.middlewares.use(redirect);
    },
    configurePreviewServer(server) {
      server.middlewares.use(redirect);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: '/atlas-cdp/',
  plugins: [
    baseSlashRedirect('/atlas-cdp/'),
    // `x.lesson.tsx?lesson-meta` -> only the lesson's id, title, summary... (light Learn index).
    lessonMetaPlugin(),
    react(),
    tailwindcss(),
    ...(mode === 'analyze'
      ? [visualizer({ filename: 'stats.html', template: 'treemap', gzipSize: true, brotliSize: true })]
      : []),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Our own chunks stay under 600 kB: the biggest is ECharts (about 515 kB). One vendor file is
    // bigger: axe-core (about 660 kB, minified upstream, cannot be split). It loads only when a
    // reader presses "Run axe" in the testing/axe lesson, so we allow it here instead of hiding it.
    // PITFALL: do not raise this again to silence a new warning; split the new chunk instead.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // PITFALL: a group also pulls in every module its matches import (React, zustand...).
            // Without this first group, React landed inside the react-flow chunk, and the first
            // page had to download all of React Flow just to get React. Higher priority wins.
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler|use-sync-external-store|zustand)[\\/]/,
              priority: 40,
            },
            { name: 'react-flow', test: /node_modules[\\/]@xyflow[\\/]/, priority: 30 },
            { name: 'echarts', test: /node_modules[\\/](echarts|zrender)[\\/]/, priority: 20 },
            { name: 'd3-force', test: /node_modules[\\/]d3-/, priority: 10 },
            // Small UI and data libraries that the shell needs on every page. Without this group,
            // Rolldown made one tiny file per icon and per Radix part (about 40 extra requests).
            {
              name: 'vendor',
              test: /node_modules[\\/](radix-ui|@radix-ui|lucide-react|cmdk|class-variance-authority|clsx|tailwind-merge|@tanstack[\\/]query|@tanstack[\\/]react-query|@reduxjs|redux|react-redux|immer|reselect|zod|i18next|react-i18next|react-router)[\\/]/,
              priority: 5,
            },
          ],
        },
      },
    },
  },
  server: { port: 5173 },
  preview: { port: 4173, strictPort: true },
  test: {
    name: 'portal',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    // Full-app integration tests render the router, store and lazy chunks; give them room under load.
    testTimeout: 15_000,
  },
}));

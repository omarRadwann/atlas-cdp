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
 * TRADE-OFF  Named chunks add a few requests but keep the first load small and cache well.
 * SAY IT "Heavy libraries live in their own chunks and load only on the route that needs them."
 * SEE    learn/performance/code-splitting
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: '/atlas-cdp/',
  plugins: [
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
    // The mock back end (MSW + faker data) is one lazy chunk of about 550 kB; that is expected.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-flow', test: /node_modules[\\/]@xyflow[\\/]/, priority: 30 },
            { name: 'echarts', test: /node_modules[\\/](echarts|zrender)[\\/]/, priority: 20 },
            { name: 'd3-force', test: /node_modules[\\/]d3-/, priority: 10 },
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
  },
}));

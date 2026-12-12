/**
 * WHAT   Bundle budget check: measures what the first page load downloads and fails if it
 *        grows past the budget or if a heavy library sneaks into it.
 * WHY    Bundle size creeps up one import at a time. A number in CI stops the creep at the
 *        pull request that causes it, when it is cheap to fix.
 * TOPIC  Performance budgets; code splitting you can prove.
 * HOW    Read dist/index.html, collect the entry script, every modulepreload and the CSS it
 *        links, gzip each file (level 9, like most CDNs) and add them up. Then list all chunks
 *        and check that the heavy ones (React Flow, ECharts, d3, MSW, the lesson registry, axe-core, the Study panel) are
 *        not in that first-load set. Run after `pnpm build`: `pnpm --filter @atlas/portal size`.
 * TRADE-OFF  Gzip in Node is close to, not equal to, what a host serves (brotli is smaller).
 *        The budget is a guard rail, set a little above today's measured size.
 * SAY IT "We have a size budget in CI, and a test that heavy libraries stay in lazy chunks."
 * SEE    apps/portal/vite.config.ts, .github/workflows/ci.yml, learn/performance/code-splitting
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** First-load budget in kB (gzip). Measured at Stage 3: JS 289.7, CSS 9.9. */
const BUDGET_KB = { js: 300, css: 12 };
/** Chunk name prefixes that must never be on the first load. */
const LAZY_ONLY = [
  'react-flow',
  'echarts',
  'd3-force',
  'registry',
  'browser',
  'http-response',
  'dagre',
  'axe',
  // The Study panel and guide (and the study content they import) load only when opened.
  'StudyPanel',
  'StudyGuidePage',
  'study-content',
];

const dist = new URL('../dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');
const initial = [...html.matchAll(/(?:src|href)="\/atlas-cdp\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);

const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;
const gz = (file) => gzipSync(readFileSync(new URL(file, dist)), { level: 9 }).length;

let js = 0;
let css = 0;
for (const file of initial) {
  if (file.endsWith('.js')) js += gz(file);
  else css += gz(file);
}

const errors = [];
const leaked = initial.filter((file) => LAZY_ONLY.some((name) => file.startsWith(`assets/${name}-`)));
if (leaked.length > 0) errors.push(`Heavy chunks on the first load: ${leaked.join(', ')}`);
if (kb(js) > BUDGET_KB.js) errors.push(`First-load JS ${kb(js)} kB gzip > budget ${BUDGET_KB.js} kB`);
if (kb(css) > BUDGET_KB.css) errors.push(`First-load CSS ${kb(css)} kB gzip > budget ${BUDGET_KB.css} kB`);

const lazy = readdirSync(join(dist.pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'assets'))
  .filter((file) => file.endsWith('.js') && !initial.includes(`assets/${file}`))
  .map((file) => ({ file, size: gz(`assets/${file}`) }))
  .sort((a, b) => b.size - a.size)
  .slice(0, 6);

console.log(
  `First load: ${initial.length} files, JS ${kb(js)} kB gzip (budget ${BUDGET_KB.js}), CSS ${kb(css)} kB gzip (budget ${BUDGET_KB.css})`,
);
console.log('Largest lazy chunks (gzip):');
for (const { file, size } of lazy) console.log(`  ${file.padEnd(40)} ${kb(size)} kB`);

if (errors.length > 0) {
  for (const error of errors) console.error(`FAIL ${error}`);
  process.exit(1);
}
console.log('Bundle budget: OK');

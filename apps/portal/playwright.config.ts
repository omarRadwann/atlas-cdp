/**
 * WHAT   Playwright configuration for end-to-end tests.
 * WHY    E2E tests run against the real production build under the real base path, so they
 *        catch problems unit tests cannot (service worker scope, chunk loading, routing).
 * TOPIC  End-to-end testing with Playwright.
 * HOW    `webServer` builds the app and serves it with `vite preview` on port 4173.
 *        Tests open `/atlas-cdp/`. Chromium only, to keep CI fast.
 * SEE    apps/portal/e2e/smoke.spec.ts
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // WHY a cap: every test runs the whole app plus the in-browser mock back end (with 150-600 ms of
  // fake latency). Too many at once makes them slow and flaky, not faster.
  workers: process.env.CI ? 2 : 4,
  // Pages load lazy chunks and wait for mock latency; 10 s is enough and still fails fast on a hang.
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/atlas-cdp/',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm build && pnpm preview',
    url: 'http://localhost:4173/atlas-cdp/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});

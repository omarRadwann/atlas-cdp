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

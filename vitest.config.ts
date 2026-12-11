/**
 * WHAT   Root Vitest configuration: runs every package's tests with one command.
 * TOPIC  Testing: Vitest projects in a monorepo.
 * HOW    Each project folder has its own config (environment, setup files, plugins).
 *        `pnpm test` runs them all; `pnpm vitest --project portal` runs one.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['packages/domain', 'packages/mock-server', 'packages/ui', 'apps/portal'],
  },
});

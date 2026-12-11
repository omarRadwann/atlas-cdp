/**
 * WHAT   Vitest config for the mock back end (Node environment with MSW `setupServer`).
 * TOPIC  Testing: contract tests for mock endpoints.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'mock-server', environment: 'node', include: ['src/**/*.test.ts'] },
});

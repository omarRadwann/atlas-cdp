/**
 * WHAT   Vitest config for the pure domain package (Node environment, no DOM).
 * TOPIC  Testing: pure unit tests.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'domain', environment: 'node', include: ['src/**/*.test.ts'] },
});

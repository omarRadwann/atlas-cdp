/**
 * WHAT   Vite config for the UI package: used by Storybook and by Vitest.
 * TOPIC  Tooling: one config for the component workshop and the component tests.
 * HOW    React (oxc JSX transform) and Tailwind plugins; tests run in jsdom.
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    name: 'ui',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
});

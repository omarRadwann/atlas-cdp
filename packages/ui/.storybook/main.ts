/**
 * WHAT   Storybook configuration for the design system.
 * WHY    A workshop to see every component state, in light/dark and LTR/RTL, without the app.
 * TOPIC  Storybook 11 with the React + Vite framework.
 * HOW    Stories live next to components (`src/**\/*.stories.tsx`). The package's
 *        `vite.config.ts` (React + Tailwind plugins) is picked up automatically.
 *        Addons: a11y (axe on every story), docs, themes (light/dark switch).
 * TRADE-OFF  No react-docgen package is installed, so prop tables may be empty; stories show usage instead.
 * SAY IT "Storybook is the design system's catalogue and its visual test bench."
 * SEE    packages/ui/.storybook/preview.tsx
 */
import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-docs', '@storybook/addon-themes'],
  core: { disableTelemetry: true },
};

export default config;

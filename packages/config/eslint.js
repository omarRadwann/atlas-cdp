/**
 * WHAT   The shared ESLint flat config for the whole monorepo.
 * WHY    Lint rules catch bugs the compiler cannot (hook rules, a11y, floating promises) and
 *        enforce the architecture: who may import whom (ARCHITECTURE.md section 4).
 * TOPIC  ESLint flat config; typescript-eslint strict type-checked rules; import boundaries.
 * HOW    - typescript-eslint `strictTypeChecked` + `stylisticTypeChecked` with the project service.
 *        - React: rules of hooks (and the React Compiler rules), react-refresh, jsx-a11y.
 *        - TanStack Query rules (query keys must include every variable used).
 *        - eslint-plugin-boundaries: elements are the app folders and the packages; the
 *          `boundaries/dependencies` rule lists what each element may import.
 *        - `no-restricted-imports` keeps React and the DOM out of the domain package.
 * TRADE-OFF  Type-aware rules are slower (they run the TypeScript checker) but catch real bugs.
 * SAY IT "The dependency rules are enforced by lint, not by good intentions."
 * SEE    docs/ARCHITECTURE.md section 4
 */
import js from '@eslint/js';
import query from '@tanstack/eslint-plugin-query';
import { defineConfig, globalIgnores } from 'eslint/config';
import boundaries from 'eslint-plugin-boundaries';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import storybook from 'eslint-plugin-storybook';
import globals from 'globals';
import { createRequire } from 'node:module';
import tseslint from 'typescript-eslint';

const require = createRequire(import.meta.url);

/**
 * Builds the config for a repo root.
 * @param {string} rootDir absolute path of the repo root
 */
export function createConfig(rootDir) {
  return defineConfig([
    globalIgnores([
      '**/dist/**',
      '**/storybook-static/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/node_modules/**',
      'apps/portal/public/mockServiceWorker.js',
      'apps/portal/stats.html',
    ]),
    js.configs.recommended,
    {
      files: ['**/*.{ts,tsx}'],
      extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
      languageOptions: {
        globals: globals.browser,
        parserOptions: {
          projectService: { allowDefaultProject: ['vitest.config.ts'] },
          tsconfigRootDir: rootDir,
        },
      },
      rules: {
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
        '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
        '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
        '@typescript-eslint/consistent-type-definitions': 'off',
        '@typescript-eslint/no-ts-comment': 'off',
        '@typescript-eslint/ban-ts-comment': [
          'error',
          { 'ts-ignore': true, 'ts-expect-error': 'allow-with-description' },
        ],
      },
    },
    {
      files: ['**/*.tsx'],
      extends: [reactHooks.configs.flat['recommended-latest'], jsxA11y.configs.strict, reactRefresh.configs.vite],
      rules: {
        // We do not run the React Compiler, so "the compiler will skip this hook" is not a problem.
        'react-hooks/incompatible-library': 'off',
        // Scrollable regions must be focusable for keyboard users (WCAG 2.1.1, axe scrollable-region-focusable).
        'jsx-a11y-x/no-noninteractive-tabindex': ['error', { roles: ['region', 'tabpanel'], tags: [] }],
      },
    },
    {
      // A component library exports variant helpers next to components; fast refresh in the
      // workshop is not worth splitting every file in two.
      files: ['packages/ui/src/**/*.tsx'],
      rules: { 'react-refresh/only-export-components': 'off' },
    },
    {
      // Test setup files stub browser APIs with empty functions on purpose.
      files: ['**/test/setup.ts', '**/*.test.{ts,tsx}', '**/shared/test/**'],
      rules: {
        '@typescript-eslint/no-empty-function': 'off',
        '@typescript-eslint/unbound-method': 'off',
        '@typescript-eslint/class-literal-property-style': 'off',
      },
    },
    query.configs['flat/recommended'],
    storybook.configs['flat/recommended'],
    {
      files: ['**/*.{js,mjs,cjs}'],
      extends: [tseslint.configs.disableTypeChecked],
      languageOptions: { globals: globals.node },
    },
    // The domain package is pure: no React, no UI, no app code.
    {
      files: ['packages/domain/src/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['react', 'react-*', '@atlas/ui*', '@atlas/mock-server*', '@/*'],
                message: 'packages/domain must stay pure (no React, UI or app imports).',
              },
            ],
          },
        ],
      },
    },
    // Architecture boundaries (ARCHITECTURE.md section 4).
    {
      files: ['apps/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
      plugins: { boundaries },
      settings: {
        'import/resolver': {
          [require.resolve('eslint-import-resolver-typescript')]: {
            project: ['apps/portal/tsconfig.json', 'packages/*/tsconfig.json'],
            noWarnOnMultipleProjects: true,
          },
        },
        'boundaries/elements': [
          { type: 'portal-test', pattern: 'apps/portal/src/test' },
          { type: 'app', pattern: 'apps/portal/src/app' },
          { type: 'shell', pattern: 'apps/portal/src/shell' },
          // The Study panel: a shell-level module (not a product feature). Features never import it.
          { type: 'study', pattern: 'apps/portal/src/study' },
          { type: 'feature', pattern: 'apps/portal/src/features/*', capture: ['name'] },
          { type: 'shared', pattern: 'apps/portal/src/shared' },
          { type: 'ui-package', pattern: 'packages/ui/src' },
          { type: 'domain-package', pattern: 'packages/domain/src' },
          { type: 'mock-package', pattern: 'packages/mock-server/src' },
        ],
        'boundaries/include': ['apps/portal/src/**/*.{ts,tsx}', 'packages/*/src/**/*.{ts,tsx}'],
      },
      rules: {
        'boundaries/dependencies': [
          'error',
          {
            default: 'disallow',
            policies: [
              {
                from: { element: { type: 'app' } },
                allow: {
                  to: { element: { types: ['app', 'shell', 'study', 'shared', 'ui-package', 'domain-package'] } },
                },
              },
              // The portal entry (main.tsx) is not an element; it may start the mock worker.
              {
                from: { element: { type: 'shell' } },
                allow: {
                  to: { element: { types: ['app', 'shell', 'study', 'shared', 'ui-package', 'domain-package'] } },
                },
              },
              {
                from: { element: { type: 'study' } },
                allow: { to: { element: { types: ['app', 'study', 'shared', 'ui-package', 'domain-package'] } } },
              },
              {
                from: { element: { type: 'feature' } },
                allow: { to: { element: { types: ['app', 'shared', 'ui-package', 'domain-package'] } } },
              },
              // A feature may import ANOTHER feature only through its public index.ts.
              {
                from: { element: { type: 'feature' } },
                allow: { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } },
              },
              {
                from: { element: { type: 'shared' } },
                allow: { to: { element: { types: ['app', 'shared', 'ui-package', 'domain-package'] } } },
              },
              {
                from: { element: { type: 'portal-test' } },
                allow: { to: { element: { types: ['mock-package', 'domain-package'] } } },
              },
              { from: { element: { type: 'ui-package' } }, allow: { to: { element: { type: 'ui-package' } } } },
              { from: { element: { type: 'domain-package' } }, allow: { to: { element: { type: 'domain-package' } } } },
              {
                from: { element: { type: 'mock-package' } },
                allow: { to: { element: { types: ['mock-package', 'domain-package'] } } },
              },
            ],
          },
        ],
      },
    },
    // Tests may use the mock server directly (to override handlers).
    {
      files: ['**/*.test.{ts,tsx}', 'apps/portal/src/shared/test/**'],
      rules: { 'boundaries/dependencies': 'off' },
    },
  ]);
}

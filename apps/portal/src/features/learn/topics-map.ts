/**
 * WHAT   The topics map: each line of a senior front-end job description, with the Atlas
 *        screens and files that show it and the lessons that teach it.
 * WHY    In an interview you are asked "where have you done X?". This table answers with a
 *        screen to open, a file to read and a lesson to revise, for every line.
 * TOPIC  Data-driven pages; template literal types for typed ids and paths.
 * HOW    Plain data, typed so a lesson id must look like "<track>/<slug>". A test checks that
 *        every lesson id exists in the registry and every file exists on disk, so the map
 *        cannot drift from the code. The text is English only, like the lessons.
 * TRADE-OFF  A hand-written map can go stale in meaning (a file still exists but no longer
 *        shows the topic). The test catches moves and renames, not that; review it with the code.
 * SAY IT "Every claim on my CV points at a file and a test in this repo."
 * SEE    apps/portal/src/features/learn/pages/TopicsMapPage.tsx,
 *        apps/portal/src/features/learn/__tests__/topics-map.test.tsx
 */
import type { LessonId } from './types.ts';

/** A path inside the repo, e.g. "apps/portal/src/shell/Sidebar.tsx". */
export type RepoPath = `${'apps' | 'packages' | 'docs' | '.github'}/${string}`;

/** One screen in the running app that shows the topic. */
export interface TopicScreen {
  readonly label: string;
  /** In-app route, e.g. "/segments". */
  readonly to: `/${string}`;
}

/** One job-description line and where Atlas shows it. */
export interface TopicEntry {
  readonly id: string;
  /** The job-description line, in plain words. */
  readonly line: string;
  /** One or two sentences: how Atlas covers it, honestly (including what it does not do). */
  readonly summary: string;
  readonly screens: readonly TopicScreen[];
  readonly files: readonly RepoPath[];
  readonly lessons: readonly LessonId[];
}

export const TOPICS_MAP: readonly TopicEntry[] = [
  {
    id: 'portal',
    line: 'Multi-product portal with unified navigation, feature toggling and shared workflows',
    summary:
      'Each product is a feature folder with a manifest; the shell finds them by glob and builds the sidebar, product switcher and routes. Flags and permissions hide products, and cross-links join them (customer to identity graph, segment to pipeline, live event to customer).',
    screens: [
      { label: 'Home and product switcher', to: '/' },
      { label: 'Co-pilot (behind the "copilot" flag)', to: '/copilot' },
    ],
    files: [
      'apps/portal/src/shared/feature/manifest.ts',
      'apps/portal/src/app/features/registry.ts',
      'apps/portal/src/shell/Sidebar.tsx',
      'apps/portal/src/shell/ProductSwitcher.tsx',
      'apps/portal/src/app/guards/guards.tsx',
      'packages/domain/src/flags/flags.ts',
      'apps/portal/src/app/store/flags-slice.ts',
    ],
    lessons: ['patterns/factory-registry', 'solid/open-closed', 'patterns/provider-di'],
  },
  {
    id: 'cdp-screens',
    line: 'Identity graph explorer, segment builder UI and real-time analytics dashboards',
    summary:
      'Three working products on a mock back end: an identity graph with two renderers, a nested AND/OR segment builder with undo and autosave, and a live dashboard fed by a mock WebSocket.',
    screens: [
      { label: 'Identity graph', to: '/identity' },
      { label: 'Segments', to: '/segments' },
      { label: 'Live dashboard', to: '/live' },
    ],
    files: [
      'apps/portal/src/features/identity-graph/routes/NeighbourhoodRoute.tsx',
      'apps/portal/src/features/segments/components/RuleGroupEditor.tsx',
      'apps/portal/src/features/segments/routes/SegmentEditorRoute.tsx',
      'apps/portal/src/features/live-dashboard/live-pipeline.ts',
      'apps/portal/src/features/live-dashboard/store.ts',
    ],
    lessons: ['patterns/composite', 'patterns/visitor', 'realtime/batching', 'performance/canvas-svg-dom'],
  },
  {
    id: 'design-system',
    line: 'Design system of reusable, accessible, performant components',
    summary:
      'packages/ui holds tokens, Radix-based primitives with cva variants, a virtualized data table and an axe helper used in unit tests. Every page is also scanned with axe in Playwright.',
    screens: [{ label: 'Customers table', to: '/customers' }],
    files: [
      'packages/ui/src/styles/tokens.css',
      'packages/ui/src/components/button.tsx',
      'packages/ui/src/components/dialog.tsx',
      'packages/ui/src/data-table/data-table.tsx',
      'packages/ui/src/test/axe.ts',
    ],
    lessons: [
      'design-system/tokens',
      'design-system/cva-variants',
      'design-system/radix-and-accessibility',
      'design-system/rtl',
      'patterns/compound-components',
    ],
  },
  {
    id: 'performance',
    line: 'Performance: virtualization for lists and graphs, code splitting, lazy loading, rendering optimization',
    summary:
      'Lists use TanStack Virtual; the identity graph switches to a canvas renderer and runs its force layout in a worker. Every feature route is lazy, and React Flow, ECharts and d3-force live in their own chunks.',
    screens: [
      { label: 'Customers (virtual rows)', to: '/customers' },
      { label: 'Identity graph sample (2,000+ nodes)', to: '/identity/sample' },
    ],
    files: [
      'apps/portal/src/features/customers/components/InfiniteCustomerList.tsx',
      'apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx',
      'apps/portal/src/features/identity-graph/worker/protocol.ts',
      'apps/portal/vite.config.ts',
      'apps/portal/src/shared/perf/perf-meter.ts',
    ],
    lessons: [
      'performance/virtualization',
      'performance/code-splitting',
      'performance/web-workers',
      'performance/profiling',
      'react-internals/memo-and-friends',
    ],
  },
  {
    id: 'forms',
    line: 'Complex forms with dynamic validation, conditional logic and multi-step workflows',
    summary:
      'The segment wizard is a multi-step flow driven by a small state machine; condition rows change their value editor by field type; pipeline node settings are a form built from a zod schema.',
    screens: [
      { label: 'New segment wizard', to: '/segments/new' },
      { label: 'Pipelines (node settings form)', to: '/pipelines' },
    ],
    files: [
      'apps/portal/src/features/segments/routes/SegmentWizardRoute.tsx',
      'apps/portal/src/features/segments/wizard-machine.ts',
      'apps/portal/src/features/segments/components/RuleConditionRow.tsx',
      'apps/portal/src/features/pipelines/components/SchemaForm.tsx',
      'packages/domain/src/segments/validate.ts',
    ],
    lessons: ['patterns/state-machine', 'typescript/discriminated-unions', 'patterns/factory-registry'],
  },
  {
    id: 'testing',
    line: 'Testing: unit, integration and end-to-end',
    summary:
      'Vitest runs domain unit tests and React Testing Library integration tests against MSW; Playwright runs one end-to-end spec per product with an axe scan on each page.',
    screens: [],
    files: [
      'packages/domain/src/segments/evaluate.test.ts',
      'apps/portal/src/features/segments/__tests__/segment-editor.test.tsx',
      'apps/portal/src/test/setup.ts',
      'apps/portal/e2e/segments.spec.ts',
      'apps/portal/playwright.config.ts',
    ],
    lessons: ['testing/pyramid', 'testing/rtl-queries', 'testing/msw', 'testing/playwright', 'testing/axe'],
  },
  {
    id: 'react-flow',
    line: 'Node-based UIs (React Flow)',
    summary:
      'The pipeline editor uses React Flow 13 with custom nodes, connection rules, auto layout, copy and paste, undo and keyboard-only connecting. The identity graph uses it as its DOM renderer.',
    screens: [{ label: 'Pipelines', to: '/pipelines' }],
    files: [
      'apps/portal/src/features/pipelines/components/PipelineCanvas.tsx',
      'apps/portal/src/features/pipelines/components/nodes/PipelineNode.tsx',
      'apps/portal/src/features/pipelines/model/connection.ts',
      'apps/portal/src/features/pipelines/components/KeyboardConnect.tsx',
      'apps/portal/src/features/identity-graph/renderers/flow/FlowRenderer.tsx',
    ],
    lessons: [
      'react-flow/controlled-flow',
      'react-flow/custom-nodes-and-handles',
      'react-flow/connection-validation',
      'react-flow/auto-layout',
      'react-flow/undo-redo',
      'react-flow/performance',
    ],
  },
  {
    id: 'state',
    line: 'Complex state (Zustand, Jotai, Redux Toolkit) with real-time sync',
    summary:
      'Redux Toolkit holds app-wide state (session, flags, preferences); Zustand holds each editor and the live dashboard; TanStack Query holds server data. Jotai is taught in a lesson demo only, not used in the app. Real-time data arrives over a WebSocket client with reconnect and gap checks.',
    screens: [{ label: 'Live dashboard', to: '/live' }],
    files: [
      'apps/portal/src/app/store/store.ts',
      'apps/portal/src/features/pipelines/store.ts',
      'apps/portal/src/features/live-dashboard/store.ts',
      'apps/portal/src/shared/realtime/realtime-client.ts',
      'apps/portal/src/shared/realtime/connection-machine.ts',
    ],
    lessons: [
      'state/server-vs-client-state',
      'state/redux-toolkit',
      'state/zustand',
      'state/jotai',
      'realtime/reconnect',
      'realtime/ordering-and-gaps',
      'realtime/conflicts',
    ],
  },
  {
    id: 'typescript',
    line: 'Advanced TypeScript: generics, conditional types, mapped types, type guards, discriminated unions',
    summary:
      'Branded ids, a Result type, a generic history, a segment tree as a discriminated union with exhaustive checks, and a lesson type whose id must start with its track.',
    screens: [],
    files: [
      'packages/domain/src/core/brand.ts',
      'packages/domain/src/core/result.ts',
      'packages/domain/src/history/history.ts',
      'packages/domain/src/segments/types.ts',
      'apps/portal/src/features/learn/types.ts',
    ],
    lessons: [
      'typescript/generics-and-constraints',
      'typescript/conditional-types-and-infer',
      'typescript/mapped-types',
      'typescript/type-guards-and-assertions',
      'typescript/discriminated-unions',
      'typescript/branded-types',
    ],
  },
  {
    id: 'react-internals',
    line: 'React internals: fiber, reconciliation, concurrent features, Suspense',
    summary:
      'The app uses Suspense with useSuspenseQuery on the Customer 360 page, useDeferredValue for graph and list search, and useSyncExternalStore for outside stores. The lessons show fiber, render and commit, and keys with live demos.',
    screens: [{ label: 'Customer 360 (Suspense panels)', to: '/customers' }],
    files: [
      'apps/portal/src/features/customers/routes/Customer360Route.tsx',
      'apps/portal/src/features/customers/components/customer360/PanelBoundary.tsx',
      'apps/portal/src/features/identity-graph/components/NodeSearch.tsx',
      'apps/portal/src/features/learn/hooks/useProgress.ts',
    ],
    lessons: [
      'react-internals/fiber-and-scheduling',
      'react-internals/render-vs-commit',
      'react-internals/reconciliation-and-keys',
      'react-internals/use-transition',
      'react-internals/use-deferred-value',
      'react-internals/suspense-and-use',
      'react-internals/error-boundaries',
    ],
  },
  {
    id: 'test-tools',
    line: 'Jest, React Testing Library, Playwright, Cypress',
    summary:
      'Atlas uses Vitest (Jest-compatible API: describe, it, expect, vi instead of jest) with React Testing Library, and Playwright for end-to-end. It does not use Cypress. The ideas carry over: both drive a real browser and find elements by role or text; Cypress runs inside the page with its own command queue, while Playwright drives the browser from outside with async/await and can run many browsers and tabs in parallel.',
    screens: [],
    files: [
      'apps/portal/vite.config.ts',
      'apps/portal/src/test/setup.ts',
      'apps/portal/e2e/pipelines.spec.ts',
      'apps/portal/playwright.config.ts',
    ],
    lessons: ['testing/rtl-queries', 'testing/playwright', 'testing/async-and-sockets'],
  },
];

# Build plan

Three stages. Stage 1 is one builder. Stage 2 builders work in parallel and each touches only the
folders listed for it. Stage 3 is one builder. Every phase ends with
`pnpm typecheck && pnpm lint && pnpm test && pnpm build` passing.

How parallel work stays safe:
- Stage 1 installs **every** dependency for the whole project. Stage 2 adds none.
- Features, mock handlers and lessons **self-register** through `import.meta.glob`; no shared
  registry file is edited in Stage 2.
- Each Stage 2 phase owns: `apps/portal/src/features/<name>/`, `packages/domain/src/<name>/`,
  `packages/mock-server/src/<name>/`, and `apps/portal/e2e/<name>.spec.ts`. Nothing else.
- If a Stage 2 builder needs a missing shared primitive, it builds it inside its own feature folder
  and lists it in its final report under "promote to packages/ui".

---

## Stage 1: Foundation (one builder)

### 1.1 Workspace
- pnpm workspace as in ARCHITECTURE.md section 4. `packages/config` holds the base tsconfig
  (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESLint flat config
  (typescript-eslint strict, react-hooks, jsx-a11y, import boundaries rule for section 4), Prettier.
- Root scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `test:e2e`, `storybook`, `analyze`.
- Vite config: `base: '/atlas-cdp/'`, path aliases, manual chunks for `@xyflow/react`, `echarts`, `d3-force`.
- Install all dependencies from ARCHITECTURE.md section 3, plus: `dagre` (or `@dagrejs/dagre`),
  `d3-force`, `d3-quadtree`, `cmdk`, `lucide-react`, `clsx`, `tailwind-merge`,
  `class-variance-authority`, `date-fns`, `nanoid`, `immer`, `jotai`, `@faker-js/faker`,
  `vitest-axe` or `jest-axe`, `@axe-core/playwright`, `rollup-plugin-visualizer`.

### 1.2 `packages/domain` (shared core)
- Branded ids: `CustomerId`, `SegmentId`, `PipelineId`, `IdentityNodeId`.
- Entities and zod schemas: `Customer`, `CustomerEvent`, `Identifier` (email | phone | device | cookie | loyaltyId),
  `Role` (`admin | marketer | analyst | viewer`), `Permission`, `FeatureFlag`, `Paginated<T>` (offset) and `CursorPage<T>`.
- `Result<T, E>` type and helpers. `assertNever`. `ApiError` discriminated union
  (`network | http | validation | aborted`).
- `history/`: generic undo/redo using the Command pattern (`execute`, `undo`, `redo`, coalescing, max depth). Fully unit tested.
- `batching/`: `createBatcher` (time and size based) and `RingBuffer<T>`. Fully unit tested.
- `graph/`: `hasCycle`, `topologicalSort`, `connectedComponent` on a generic adjacency type. Fully unit tested.

### 1.3 `packages/mock-server`
- Deterministic seeded data (faker with a fixed seed): 100,000 customers generated lazily from the
  index (do not allocate 100,000 objects up front), each with 1-6 identifiers and an event history.
  Cities and names fit a Gulf market; all invented.
- MSW browser worker + node server (for tests) from the same handlers. Handlers are collected with
  `import.meta.glob('./*/handlers.ts')`.
- Shared middleware: latency 150-600 ms, a `?fail=` and a dev-panel switch to inject errors/slow
  network, role enforcement returning 403, PII masking unless `pii:read`.
- Stage 1 endpoints: `POST /api/session` (pick a role, no password), `GET /api/session`,
  `GET /api/flags`, `PATCH /api/flags/:key`.
- WebSocket mock at `/ws/events` using MSW's WebSocket API: emits events with a `seq` number at a
  configurable rate (1-500 per second), supports `subscribe`, `snapshot`, and simulated disconnects.
  If MSW's WebSocket mocking is not usable in the installed version, fall back to an in-memory
  transport behind the same `RealtimeClient` interface and say so in the report.
- The worker also starts in the production build (the hosted site has no server). Show a small
  "Mock data, served in your browser" badge in the shell.

### 1.4 `packages/ui` (design system)
- Tokens as CSS variables (color, radius, spacing, shadow, z-index, motion), light and dark themes,
  a runtime brand color (white-label) that derives a palette. Tailwind v4 theme maps to the tokens.
- Primitives in the shadcn/ui style on Radix, variants with `cva`: Button, IconButton, Input,
  Textarea, Select, Combobox, Checkbox, Switch, RadioGroup, Label, FormField, Dialog, Sheet,
  Popover, Tooltip, DropdownMenu, Tabs, Badge, Card, Skeleton, Spinner, Toast, EmptyState,
  ErrorState, Breadcrumbs, Pagination, Kbd, VisuallyHidden, ScrollArea, Separator.
- `DataTable` (TanStack Table, compound API, sorting, column visibility, row selection, optional
  virtualization, correct ARIA including `aria-rowcount`).
- All components work in RTL and pass axe. Storybook story for each with states and an RTL toggle.

### 1.5 `apps/portal` shell
- Providers: Redux store, QueryClient, i18n, theme, `HttpClient` and `RealtimeClient` by context (dependency injection).
- `HttpClient`: typed `fetch` wrapper, `AbortSignal`, zod parsing at the boundary, maps failures to `ApiError`.
- `RealtimeClient` interface + WebSocket implementation: status state machine
  (`idle | connecting | open | reconnecting | closed`), exponential backoff with jitter, heartbeat,
  sequence-gap detection, resync by snapshot, `subscribe(topic, listener)`.
- Redux Toolkit slices: `session` (user, role, permissions), `flags`, `notifications`, `preferences`
  (theme, language, density, persisted). Listener middleware example: persist preferences; show a
  toast on `ApiError`. Typed hooks.
- Router: data router with `basename`, lazy feature routes, route-level error boundaries, a
  permission guard, a feature-flag guard, pending UI with `useNavigation`, scroll restoration.
  Features are discovered with `import.meta.glob('../features/*/index.ts')`; each exports a
  `FeatureManifest` (`id`, `titleKey`, `icon`, `requiredPermission`, `flag?`, `routes`, `navOrder`).
- Shell: sidebar navigation built from manifests, product switcher, role switcher, language switcher
  (English/Arabic, sets `dir`), theme switcher, brand color picker, command palette (`cmdk`), toasts,
  connection status indicator, dev panel (latency, error injection, event rate).
- Pages: sign-in (choose a role), home (cards for each product), 404, 403.
- `public/404.html` redirect trick for deep links on GitHub Pages.
- A stub `index.ts` + placeholder page for each Stage 2 feature so the nav works from day one.
- `.github/workflows/ci.yml` (typecheck, lint, test, build, Playwright) and `deploy.yml` (build and
  publish `apps/portal/dist` to GitHub Pages with the official Pages actions).

### 1.6 Acceptance
- `pnpm dev` runs; sign in as each role; nav hides what the role cannot see; language switch flips
  the whole layout; theme and brand color work; the dev panel changes latency.
- Unit tests for domain helpers, `HttpClient`, `RealtimeClient` (fake timers), slices. One Playwright smoke test.
- Report: versions installed, any deviation from ARCHITECTURE.md and why.

---

## Stage 2: Features (parallel builders)

### 2A Customers and Customer 360
- Mock: `GET /api/customers?search&city&tier&sort&page&pageSize` (offset) and `?cursor&limit` (cursor);
  `GET /api/customers/:id`; `GET /api/customers/:id/events?cursor`; `PATCH /api/customers/:id` (tags, consent).
- List page with **two modes behind a toggle** so the reader can compare: server pagination
  (page in the URL, `placeholderData: keepPreviousData`) and infinite scroll with a virtualized
  table (`useInfiniteQuery` + TanStack Virtual, 100,000 rows).
- Search with debounce + request cancel through the query `signal`; filters and sort in URL search params;
  column chooser; row selection with bulk tag; loading, empty, error and "stale while refetching" states.
- Customer 360: profile header, identifiers (masked without `pii:read`), consent switches with
  **optimistic update and rollback**, tags, event timeline (cursor paging), small SVG charts,
  a link to this customer's identity graph. Suspense boundaries per panel; prefetch on row hover.
- Tests: query-key factory, URL-state hook, optimistic rollback (RTL + MSW), a11y of the table, one e2e.

### 2B Identity graph explorer
- Domain: `IdentityGraph` (person, identifiers, edges with `confidence` and `source`), merge/split
  helpers, neighbourhood expansion (BFS to depth N).
- Mock: `GET /api/identity/:customerId?depth`; `GET /api/identity/node/:id/neighbors`;
  `POST /api/identity/merge`; `POST /api/identity/split`; `GET /api/identity/sample?size=5000`.
- **Renderer A (React Flow)** for a person's neighbourhood (up to ~200 nodes): custom node per
  identifier type, edge label with confidence, click to expand neighbours, details side panel,
  minimap, controls, fit view, search and focus, keyboard navigation between nodes.
- **Renderer B (canvas)** for the 5,000-node sample: d3-force layout in a Web Worker, drawing on
  `<canvas>` with pan/zoom, quadtree hit testing, viewport culling, level-of-detail labels, hover
  and select. A toggle shows FPS and node count so the reader sees why the DOM version does not scale.
- Both renderers sit behind one `GraphRenderer` interface; layouts behind `LayoutStrategy`
  (`force`, `radial`, `dagre`).
- Merge and split with confirmation and undo (uses `domain/history`).
- Tests: BFS, merge/split, quadtree hit test, worker message protocol, one e2e.

### 2C Segment builder
- Domain: a rule tree as a discriminated union:
  `Group { op: 'and' | 'or', not?: boolean, children: Node[] }` and
  `Condition` variants per field type (`string`, `number`, `date`, `enum`, `boolean`, `event`
  with count and time window). Operator sets depend on the field type through mapped and
  conditional types, so an invalid operator/value pair does not compile.
  Functions: `evaluateSegment(node, customer)`, `segmentToText(node, locale)`,
  `segmentToQuery(node)`, `validateSegment(node)`, immutable tree edits by path, zod schema.
- Mock: `GET/POST /api/segments`, `GET/PUT/DELETE /api/segments/:id` (PUT takes a `version`;
  stale version returns 409), `POST /api/segments/estimate` (count + sample; slow on purpose),
  `GET /api/segment-fields`.
- UI: recursive group/condition editor; add, remove, duplicate, drag to reorder and to move between
  groups (pointer events with a keyboard alternative); field picker (combobox), operator select and
  value editor chosen from a **field-type registry**; NOT toggle; nesting limit with a clear message.
- Live audience estimate: debounced, cancels the previous request, shows the stale number dimmed
  while a new one loads, `aria-live` announcement.
- Plain-language summary of the rule; JSON view; undo/redo; unsaved-changes guard; autosave with
  409 conflict dialog (keep mine / take theirs).
- A **multi-step "Create segment" wizard** (details -> rules -> schedule -> review) with
  react-hook-form + zod, per-step validation, a state machine for steps, and a virtualized preview list.
- Segment list page with status, size, owner; duplicate and delete with optimistic updates.
- Tests: exhaustive unit tests for evaluation and tree edits, type-level tests (`expectTypeOf`),
  RTL tests for building a nested rule with the keyboard, 409 flow, one e2e.

### 2D Pipeline canvas (React Flow)
- Domain: `Pipeline` (nodes, edges, version), node kinds: sources (web events, mobile app, CRM file,
  streaming topic), transforms (filter, map fields, join, deduplicate, identity resolution,
  aggregate window), destinations (segment store, email tool, ad audience, webhook, warehouse).
  Each kind declares typed input/output ports and a zod config schema. `validatePipeline`
  (no cycles, port type compatibility, required inputs connected, exactly one path to a destination),
  `topologicalSort`, `simulateRun` (fake counts per node).
- Mock: `GET/POST /api/pipelines`, `GET/PUT /api/pipelines/:id` (versioned, 409),
  `POST /api/pipelines/:id/run` then run progress over the WebSocket topic `pipeline-run:<id>`.
- UI: node palette with drag onto canvas; **node type registry** (open/closed: a new kind is one
  file); custom nodes with typed handles; `isValidConnection` blocks wrong port types and cycles and
  explains why; custom edge with a delete button and animated flow during a run; config side panel
  generated from the node's schema (dynamic form); multi-select, copy/paste, delete, align; auto
  layout (dagre) behind `LayoutStrategy`; minimap, controls, snap to grid; undo/redo for every
  change; autosave with conflict handling; export/import JSON; validation panel listing problems
  with "focus node"; run simulation showing per-node status and row counts live.
- Controlled flow in a Zustand store using `applyNodeChanges`/`applyEdgeChanges`; `nodeTypes` and
  `edgeTypes` defined at module scope; memoized nodes; selectors so dragging one node does not
  re-render the panel. Full keyboard path: select, move with arrows, connect, delete.
- Tests: validation and layout units, store actions with history, RTL for the config form,
  e2e: build a 4-node pipeline, try an invalid connection, undo, save, reload.

### 2E Live dashboard
- Mock: uses `/ws/events`; `GET /api/metrics/summary?range`; `GET /api/metrics/timeseries?metric&range&resolution`.
- KPI tiles (events/sec, active profiles, match rate, error rate) with live deltas; a streaming
  line chart (ECharts canvas, sliding 60 s window from a ring buffer); events-by-channel bars; a
  live event feed (virtualized, pause/resume, "N new events" pill); a top-cities table.
- Pipeline: socket -> batcher (one store update per animation frame) -> Zustand ring-buffer store ->
  selectors -> chart `setOption` with only the changed series (no React re-render per point).
- Controls: event rate slider (1-500/s), pause, time range, **"naive mode" toggle** that sets state
  per message so the reader can see dropped frames in the built-in FPS/render meter.
- Historical range: downsample with LTTB before drawing; show points in vs points drawn.
- Connection states visible: reconnecting banner, resync after gap, tab hidden pauses rendering
  (`visibilitychange`) and catches up on return.
- All times stored in UTC, shown in the user's zone via `Intl`.
- Tests: LTTB, ring buffer integration, store batching with fake timers, reconnect/resync with a fake socket, one e2e.

### 2F Learn hub: framework + React internals + TypeScript + React Flow + design system
- Lesson framework per TEACHING-STANDARD.md section 4: lessons discovered with
  `import.meta.glob('./lessons/**/*.lesson.tsx')`, track sidebar, search, progress saved locally,
  prev/next, a `SourceLink` component, a `RenderCounter`, a `CodeBlock` with highlighting,
  a `Compare` (before/after) component, a quiz block from the lesson's questions.
- Tracks to write in this phase: React internals, Advanced TypeScript, React Flow, Design system.
  Each lesson has a live, editable demo.

### 2G Learn hub: state, performance, patterns, SOLID, testing, real-time
- Depends only on the lesson **type** from 2F, which Stage 1 must define in
  `features/learn/types.ts` so 2G can start at the same time. 2G writes only files under
  `features/learn/lessons/{state,performance,patterns,solid,testing,realtime}/`.
- Each pattern and SOLID lesson shows a small "before" and "after" and links to the real file in Atlas.

---

## Stage 3: Integration and release (one builder)

- **Co-pilot**: a panel in Segments. A rule-based parser turns a sentence (English, simple Arabic
  keywords) into the segment AST; the answer streams token by token (async iterator); the result is
  validated with zod and shown as a diff the user accepts or rejects. Clear note: local parser, no model call.
- Cross-links: Customer 360 -> identity graph; segment -> use as pipeline destination/source;
  dashboard event -> customer.
- Promote shared primitives the feature builders reported. Remove duplication.
- Fix every `sourceLinks` path in lessons; add a "Topics map" page: job-description line -> feature -> lessons.
- Performance pass: bundle report, lazy boundaries, budget check in CI. Record measured numbers only.
- Accessibility pass: axe across all routes in Playwright, keyboard walkthrough of canvas features.
- RTL pass in Arabic on every page.
- Root `README.md`: what it is, how to run, architecture summary, topic map, screenshots.
- `docs/INTERVIEW-GUIDE.md`: every feature's questions collected, plus a 60-second spoken tour of the project.
- Full gate: typecheck, lint, unit, component, e2e, build. Then prepare for GitHub Pages.

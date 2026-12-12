# Atlas CDP: architecture

Atlas is a small **customer data platform (CDP)** front end. It is a study project: every part exists
to teach one topic from a senior React/TypeScript job description. It is an original product with
made-up data. It copies no real company's product, name or design.

## 1. What the product does

| Product (module) | What the user does | What it teaches |
|---|---|---|
| **Portal shell** | Signs in as a role, switches product, language and theme | Routing, lazy loading, feature flags, permissions, i18n and RTL |
| **Customers** | Searches 100,000 customers, opens a Customer 360 profile | Server state, pagination vs virtualization, URL state |
| **Identity graph** | Explores how emails, phones and devices link to one person | Graph data, force layout, canvas vs DOM rendering, graph virtualization |
| **Segments** | Builds an audience with nested AND/OR rules, sees a live count | Recursive UI, discriminated unions, complex forms, debounce and cancel |
| **Pipelines** | Wires sources, transforms and destinations on a canvas | React Flow, custom nodes, validation, undo/redo, save and load |
| **Live dashboard** | Watches events arrive in real time | WebSocket, batching, canvas charts, sliding windows |
| **Co-pilot** | Types "women in Dubai who bought last week" and gets a segment | Parsing to a typed AST, streaming UI, guarded AI output |
| **Learn** | Reads a lesson and plays with a live demo for each topic | React internals, advanced TypeScript, SOLID, design patterns |

## 2. Hosting constraint that shapes the design

The app is hosted on **GitHub Pages**, which serves static files only. So:

- There is **no real back end**. A mock back end runs **inside the browser** with MSW (Mock Service Worker).
  It answers `fetch` calls and also mocks the **WebSocket** connection.
- The mock back end is a real layer with its own data, delays, errors and paging. The app code never
  knows it is mocked. Swapping in a real API means changing one base URL.
- Routing uses a base path (`/atlas-cdp/`) and a `404.html` redirect so deep links work.

## 3. Stack and why

| Concern | Choice | Why this one | Alternative to be able to discuss |
|---|---|---|---|
| Build | Vite + React 19 + TypeScript (strict) | Fast, static output for Pages | Next.js (needs a server for most features) |
| Workspace | pnpm workspaces | Shared packages with real boundaries | Nx, Turborepo |
| Routing | React Router (data router, lazy routes) | Route-level code splitting and loaders | TanStack Router |
| Server state | TanStack Query v5 | Cache, dedupe, cancel, retry, pagination | RTK Query, SWR |
| Global client state | Redux Toolkit | Session, flags, notifications; devtools, listener middleware | Context |
| Feature-local state | Zustand | Canvas and builder state with fine selectors | Jotai (shown in one Learn demo) |
| Node canvas | `@xyflow/react` (React Flow 12) | The library named in the job post | JointJS, Rete.js |
| Large graph | d3-force + `<canvas>` renderer | 5,000 nodes do not fit in the DOM | Sigma.js, Cytoscape |
| Styling | Tailwind CSS v4 + CSS variables as tokens | Named in the designer post | CSS Modules, MUI |
| Components | shadcn/ui pattern on Radix primitives + `cva` | Accessible primitives, code we own | MUI, Ant |
| Forms | react-hook-form + zod | Uncontrolled inputs, schema as the single source of types | Formik |
| Tables | TanStack Table + TanStack Virtual | Headless, virtualized | MUI DataGrid |
| Charts | ECharts (canvas) for live data, plain SVG for small charts | Canvas scales with points | Recharts, D3 |
| i18n | i18next, English and Arabic, logical CSS properties | RTL is a real requirement in the Gulf | FormatJS |
| Unit and component tests | Vitest + React Testing Library + MSW | Jest-compatible API, same mocks as the app | Jest |
| End-to-end tests | Playwright + axe | Real browser, accessibility checks | Cypress |
| Component docs | Storybook | Design system catalogue | Ladle |
| CI and deploy | GitHub Actions to GitHub Pages | Lint, types, tests, build, deploy | Vercel |

Versions: use the latest stable release of each at build time and pin them in `package.json`.
Check each library's current docs before using its API; do not rely on memory.

## 4. Workspace layout

```
atlas-cdp/
  apps/
    portal/                 the application
      src/
        app/                providers, router, store, error boundaries
        shell/              layout, navigation, product switcher, command palette
        features/
          customers/        each feature owns its routes, api, state, components, tests
          identity-graph/
          segments/
          pipelines/
          live-dashboard/
          copilot/
          learn/
        shared/             cross-feature hooks and helpers (no feature imports here)
      e2e/                  Playwright specs
  packages/
    ui/                     design system: tokens, primitives, Storybook
    domain/                 pure TypeScript: types, schemas, algorithms (no React)
    mock-server/            MSW handlers, seeded data, WebSocket simulator
    config/                 shared tsconfig, eslint, tailwind preset
  docs/                     this file, build plan, teaching standard, interview notes
```

### Dependency rule (enforced by ESLint)

```mermaid
flowchart LR
  portal[apps/portal] --> ui[packages/ui]
  portal --> domain[packages/domain]
  portal --> mock[packages/mock-server]
  mock --> domain
  ui -.-x domain
  domain -.-x ui
```

- `domain` imports nothing from React, the UI or the app. It is pure and fully unit tested.
- `ui` knows nothing about customers or segments. It is a generic design system.
- A feature never imports another feature's internals. It may import that feature's `index.ts` only.
- `shared` never imports from `features`.

## 5. Layers inside one feature

```mermaid
flowchart TB
  route[Route component: reads URL, composes] --> container[Container hooks: useQuery, store selectors]
  container --> view[View components: props in, events out]
  container --> api[api.ts: typed fetch functions + query keys]
  container --> store[store.ts: Zustand slice for local interactive state]
  api --> schema[zod schemas from packages/domain]
  store --> domainfn[pure functions from packages/domain]
```

Every feature folder has the same files:

```
features/<name>/
  index.ts            public surface (route manifest + a few types)
  routes.tsx          lazy route definitions for this feature
  api.ts              fetch functions, query keys, query options
  store.ts            Zustand store (only if the feature has interactive local state)
  components/         view components
  hooks/              feature hooks
  __tests__/          unit and component tests
  README.md           what it is, how it works, interview questions and answers
```

## 6. State: where each kind lives

| Kind | Example | Home | Reason |
|---|---|---|---|
| Server state | Customer list, segment count | TanStack Query | It is a cache of data we do not own |
| URL state | Search text, page, filters, selected node | Search params | Shareable, survives refresh, back button works |
| Global client state | Session, role, feature flags, toasts | Redux Toolkit | Read everywhere, changes rarely, needs devtools |
| Feature interactive state | Canvas nodes and edges, segment rule tree, undo stack | Zustand | Changes often; selectors stop unrelated re-renders |
| Form state | Wizard fields | react-hook-form | Uncontrolled inputs avoid a render per keystroke |
| Local state | Open or closed, hover | `useState` | Keep state as close to its use as possible |
| Derived state | "Is the pipeline valid?" | Computed during render or in a selector | Never store what you can compute |

## 7. Real-time data flow

```mermaid
sequenceDiagram
  participant WS as WebSocket (mocked by MSW)
  participant T as RealtimeClient (adapter)
  participant B as Batcher (one flush per animation frame, about 16 ms)
  participant S as Zustand store (ring buffer)
  participant C as Chart (canvas)
  WS->>T: event { seq, type, payload }
  T->>T: check seq; if gap, request snapshot
  T->>B: push(event)
  B->>S: one update per frame with N events
  S->>C: selector reads the last 60 s window
  Note over T: reconnect with exponential backoff + jitter, then resync from a snapshot
```

Rules: never set state once per message; keep a fixed-size ring buffer; the server sends a sequence
number so the client can detect loss; after a reconnect the client asks for a snapshot.

## 8. Patterns and principles, and where each one lives

| Pattern or principle | Where in the code |
|---|---|
| **Command** (undo/redo) | `domain/history` used by the pipeline canvas and the segment builder |
| **Strategy** | Graph layout: `dagre` vs `force` behind one `LayoutStrategy` interface |
| **Adapter** | `RealtimeClient` wraps WebSocket; `HttpClient` wraps `fetch` |
| **Observer / pub-sub** | Realtime subscriptions; `useSyncExternalStore` demo |
| **Factory / registry** | Pipeline node types registry; segment field-type registry |
| **Composite** | Segment rule tree: a group contains rules or groups |
| **Visitor / interpreter** | `evaluateSegment`, `segmentToText`, `segmentToQuery` walk the same tree |
| **State machine** | Multi-step "create destination" wizard; realtime connection status |
| **Repository** | `api.ts` hides transport from components |
| **Compound components** | `Tabs`, `Dialog`, `DataTable` in `packages/ui` |
| **Render props / headless hooks** | `useVirtualList`, `useCombobox` |
| **Provider + dependency injection** | Clients passed by context so tests can swap them |
| **S**ingle responsibility | Route vs container vs view split |
| **O**pen/closed | Add a node type by registering it; no core file changes |
| **L**iskov | Every `LayoutStrategy` and every chart adapter is swappable |
| **I**nterface segregation | Small prop types; `Readable` vs `Writable` store slices |
| **D**ependency inversion | Features depend on `HttpClient` and `RealtimeClient` interfaces |

## 9. Performance plan

- Route-level and component-level code splitting (`React.lazy`, dynamic `import()`); React Flow and ECharts load only with their features.
- Virtualized table (100,000 rows), virtualized rule lists, viewport culling on the canvas graph.
- `useDeferredValue` for search, `useTransition` for tab changes, Suspense boundaries per panel.
- Stable references: `nodeTypes` outside components, memoized custom nodes, Zustand selectors with shallow compare.
- Web Worker for the force layout and for segment evaluation over large samples.
- A **Performance lab** page in Learn shows each fix with a before/after toggle and a render counter.
- Bundle budget checked in CI.

## 10. Accessibility and RTL

- WCAG 2.1 AA: keyboard path for every pointer action (including canvas: arrow keys move a node, Enter connects), focus management in dialogs, visible focus, 4.5:1 contrast, `aria-live` for live counts, reduced-motion support.
- Arabic and English. `dir` on `<html>`, logical properties (`ms-`, `pe-`, `start`, `end`), mirrored icons, numbers and dates through `Intl`.
- axe runs in component tests and in Playwright.

## 11. Security posture (front end)

- Role and permission checks in the UI are for experience only; the mock server also enforces them and returns 403.
- No secrets in the client. The co-pilot uses a local rule-based parser; no API key ships to a public page.
- All external data is parsed with zod at the boundary. `unknown` in, typed out.
- PII masking: emails and phones are masked unless the role has `pii:read`.

## 12. Testing pyramid

| Level | Tool | What it covers here |
|---|---|---|
| Unit | Vitest | `packages/domain`: segment evaluation, cycle detection, history, batching |
| Component | RTL + MSW | Segment builder interactions, table states, forms, a11y with axe |
| Integration | RTL + MSW | Feature flows with real query client and mocked network |
| End-to-end | Playwright | Build a pipeline, build a segment, live dashboard, RTL switch |
| Visual | Storybook | Design system states |

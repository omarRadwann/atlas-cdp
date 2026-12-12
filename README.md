# Atlas CDP

A study project: the front end of a small **customer data platform** (CDP), where every file
teaches a topic. It is built to practise, and to show in interviews, the skills of a senior
React and TypeScript front-end role.

**Live demo:** https://omarradwann.github.io/atlas-cdp/

> All data is invented. There is no real back end: a mock back end (MSW, with a mock WebSocket)
> runs inside your browser, so the demo works on static GitHub Pages hosting.

![Identity graph explorer](docs/screenshots/identity-graph.png)

## What is inside

| Product        | What you can do                                                                                                        | Main topics                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Customers      | Browse 100,000 invented customers in a virtualized table, filter, open a Customer 360 profile                          | TanStack Query, Table and Virtual, URL state, Suspense        |
| Identity graph | Explore how emails, phones and devices link to people; merge and split with undo                                       | React Flow, a canvas renderer, a force layout in a Web Worker |
| Segments       | Build nested AND/OR rules with live audience estimates, a 4-step wizard, autosave and conflict handling                | Composite and Visitor patterns, Zustand, forms                |
| Pipelines      | Draw data pipelines on a node canvas with connection rules, auto layout, copy and paste, undo, keyboard-only editing   | React Flow 13, validation, Command pattern                    |
| Live dashboard | Watch a stream of events with charts, pause, reconnect and resync                                                      | WebSocket, batching per animation frame, ECharts              |
| Co-pilot       | Type a sentence and get a segment rule tree, with a diff and a strict check. It is a local parser, **not an AI model** | Streaming UI, guards, state machine                           |
| Learn          | 74 lessons with live demos, interview answers and links to the real code, plus a topics map                            | React internals, TypeScript, patterns, testing                |

|                                                          |                                                          |
| -------------------------------------------------------- | -------------------------------------------------------- |
| ![Customers](docs/screenshots/customers.png)             | ![Segment builder](docs/screenshots/segment-builder.png) |
| ![Pipeline editor](docs/screenshots/pipeline-editor.png) | ![Live dashboard](docs/screenshots/live-dashboard.png)   |
| ![Co-pilot](docs/screenshots/copilot.png)                | ![Learn topics map](docs/screenshots/learn-topics.png)   |

## Run it

You need Node 24 or later and pnpm 11 (`corepack enable` gives you the pinned version).

```bash
pnpm install
pnpm dev            # http://localhost:5173/atlas-cdp/
```

Sign in with any role (admin, marketer, analyst, viewer); each role sees different products and actions.

| Command          | What it does                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `pnpm typecheck` | TypeScript, strict, every package                                                        |
| `pnpm lint`      | ESLint with zero warnings allowed (includes import boundaries and a11y rules)            |
| `pnpm test`      | Vitest: domain unit tests, mock server tests, design system and portal integration tests |
| `pnpm build`     | Production build into `apps/portal/dist`                                                 |
| `pnpm size`      | Bundle budget check on the build (first-load JS and CSS, heavy chunks stay lazy)         |
| `pnpm test:e2e`  | Playwright against the production build, with axe on every route                         |
| `pnpm storybook` | The design system catalogue                                                              |
| `pnpm analyze`   | Build with a bundle treemap (`apps/portal/stats.html`)                                   |

## Study mode

The app has a built-in **Study panel** for learning the code while you click through it.

- Open it with the **Study** button in the header, or press **Alt+Shift+S** (press again to
  close; Escape inside the panel also closes it). It stays open across pages and reloads.
- **This page**: short cards for the screen you are on: a "Try it" checklist (progress is
  saved), the components on the screen, where each piece of state lives, the flows, patterns,
  roles, edge cases to test, and the files to open on GitHub.
- **Requests**: a live log of every API call and WebSocket control message as it happens. Click
  one to see why it was sent, what it returns and how it is cached. "Not seen yet" lists the
  calls this page can make that you have not triggered.
- **Interview**: flashcards with the questions an interviewer may ask about this page.
- **Full guide / print to PDF** opens `/study`: every page's notes in chapter order. Press
  Ctrl+P and choose "Save as PDF".

The panel is lazy-loaded (it is not part of the first page load). Its content lives in
`apps/portal/src/study/content/` as typed data, and a test checks that every route, file and API
path it mentions really exists.

## Architecture in short

A pnpm monorepo:

- `apps/portal`: the React 19 app. Each product is a feature folder with a manifest; the shell finds
  features with `import.meta.glob` and builds the navigation and lazy routes from them.
- `packages/domain`: pure TypeScript (types, zod schemas, algorithms). No React.
- `packages/ui`: the design system (tokens, Radix-based components, a data table).
- `packages/mock-server`: MSW handlers, seeded invented data and a WebSocket simulator.

```mermaid
flowchart LR
  portal[apps/portal] --> ui[packages/ui]
  portal --> domain[packages/domain]
  portal --> mock[packages/mock-server]
  mock --> domain
  ui -.-x domain
  domain -.-x ui
```

State lives where it fits: TanStack Query for server data, the URL for filters and selection,
Redux Toolkit for app-wide state (session, flags, preferences), Zustand for each editor and the
live dashboard, and `useState` for the rest.

```mermaid
sequenceDiagram
  participant WS as WebSocket (mocked by MSW)
  participant T as RealtimeClient
  participant B as Batcher (one flush per frame)
  participant S as Zustand store (ring buffer)
  participant C as Chart (canvas)
  WS->>T: event { seq, type, payload }
  T->>T: check seq; if gap, ask for a snapshot
  T->>B: push(event)
  B->>S: one update per frame with N events
  S->>C: selector reads the last 60 s
```

Measured at the end of Stage 3 (`pnpm size`): first-load JS 289.7 kB gzip, CSS 9.9 kB gzip.
React Flow, ECharts, d3, the mock back end and the Learn lessons load only when needed.

Read more:

- [docs/walkthrough/00-START-HERE.md](docs/walkthrough/00-START-HERE.md): a page-by-page walkthrough to read next to the running app: screens, components, every request and response, state, patterns, roles and what to test.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): stack choices, layers, state, real-time, patterns, performance, accessibility.
- [docs/INTERVIEW-GUIDE.md](docs/INTERVIEW-GUIDE.md): a 60-second tour and every interview question from the feature READMEs.
- [docs/TEACHING-STANDARD.md](docs/TEACHING-STANDARD.md): the comment and lesson format every file follows.
- Each feature has its own `README.md` in `apps/portal/src/features/<name>/`.

## Topics map

The Learn hub has a **topics map** (`/learn/topics`) that links each line of a senior front-end
job description to the screens, files and lessons that show it:

| Topic                                                   | Where to look                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Multi-product portal, feature toggles, shared workflows | `shared/feature/manifest.ts`, `app/features/registry.ts`, `shell/`, `app/guards/`    |
| Identity graph, segment builder, real-time dashboards   | `features/identity-graph`, `features/segments`, `features/live-dashboard`            |
| Accessible, reusable design system                      | `packages/ui`                                                                        |
| Virtualization, code splitting, lazy loading, rendering | `InfiniteCustomerList.tsx`, canvas renderer, layout worker, `vite.config.ts`         |
| Complex forms, multi-step flows                         | segment wizard and `wizard-machine.ts`, pipeline `SchemaForm.tsx`                    |
| Unit, integration and E2E tests                         | `packages/domain` tests, `features/*/__tests__`, `apps/portal/e2e`                   |
| Node-based UIs (React Flow)                             | `features/pipelines`, identity graph `renderers/flow`                                |
| Complex state with real-time sync                       | `app/store`, feature `store.ts` files, `shared/realtime`                             |
| Advanced TypeScript                                     | `packages/domain/src/core`, `segments/types.ts`, `learn/types.ts`                    |
| React internals                                         | Customer 360 Suspense panels, `useDeferredValue` search, Learn react-internals track |
| Jest, RTL, Playwright, Cypress                          | Vitest (Jest-style API) with RTL, Playwright; Cypress is not used                    |

## Notes

- Made-up data only; no real customers or companies.
- English and Arabic (right-to-left) throughout the app; lesson text is English.
- CI (`.github/workflows/ci.yml`) runs type check, lint, tests, build, the bundle budget and Playwright.
  `deploy.yml` publishes `apps/portal/dist` to GitHub Pages (Settings > Pages > Source: GitHub Actions).

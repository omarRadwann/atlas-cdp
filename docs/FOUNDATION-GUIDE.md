# Foundation guide (for Stage 2 and Stage 3 builders)

Stage 1 built the workspace, the shared packages and the portal shell. This page tells you how to
plug a feature in **without editing any shared file**. Read `ARCHITECTURE.md` and
`TEACHING-STANDARD.md` first; every file you add needs the teaching header.

## 1. Commands

| Command | What it does |
|---|---|
| `pnpm install` | Install (all dependencies are already declared; Stage 2 adds none) |
| `pnpm dev` | Portal at http://localhost:5173/atlas-cdp/ (mock back end runs in the page) |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm lint` | ESLint (type-aware, hooks, a11y, TanStack Query, import boundaries) |
| `pnpm test` | Vitest: projects `domain`, `mock-server`, `ui`, `portal` |
| `pnpm vitest run --project portal src/features/segments` | Only your tests |
| `pnpm build` | Production build to `apps/portal/dist` (base `/atlas-cdp/`) |
| `pnpm preview` | Serve the build at http://localhost:4173/atlas-cdp/ |
| `pnpm test:e2e` | Playwright (builds, then runs `apps/portal/e2e/*.spec.ts`) |
| `pnpm storybook` | Design system workshop on port 6006 |
| `pnpm analyze` | Build with a bundle treemap in `apps/portal/stats.html` |

Gate before you finish: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

## 2. Your folders

| Folder | Import as |
|---|---|
| `apps/portal/src/features/<name>/` | `@/features/<name>/...` (others may import only your `index.ts`) |
| `packages/domain/src/<name>/index.ts` | `@atlas/domain/<name>` (package `exports` has `"./*": "./src/*/index.ts"`) |
| `packages/mock-server/src/<name>/handlers.ts` (+ `index.ts` if you export helpers) | found by glob; helpers as `@atlas/mock-server/<name>` |
| `apps/portal/e2e/<name>.spec.ts` | Playwright picks it up |

Lint enforces the boundaries: a feature may import `app`, `shared`, `@atlas/ui`, `@atlas/domain`
and another feature's `index.ts` only. `shared` never imports features. `@atlas/domain` imports
nothing from React, the UI or the app. App code never imports `@atlas/mock-server` (tests may).

## 3. Feature manifest and routes

Each feature already has a stub `index.ts` that exports `feature` (type `FeatureManifest` from
`@/shared/feature/manifest.ts`). The shell finds it with `import.meta.glob('../../features/*/index.ts')`
and builds the nav, home card, product switcher, command palette and routes from it.

```ts
export const feature = defineFeature({
  id: 'segments',                      // = folder name = i18n namespace
  titleKey: 'segments:title',
  descriptionKey: 'segments:description',
  icon: Funnel,                        // a lucide-react icon
  path: '/segments',                   // nav target
  requiredPermission: 'segments:read',
  flag: 'segment-wizard',              // optional FlagKey: route shows "switched off" when false
  navOrder: 30,
  routes: [
    {
      path: 'segments',
      children: [
        { index: true, lazy: () => import('./routes/SegmentListRoute.tsx') },
        { path: ':segmentId', lazy: () => import('./routes/SegmentEditorRoute.tsx') },
      ],
    },
  ],
});
```

- Routes are mounted at the root, inside the signed-in layout, under a guard that checks
  `requiredPermission` and `flag`. You may also guard sub-routes with
  `RequirePermission` / `RequireFlag` from `@/app/guards/guards.tsx` (layout routes).
- A lazy route module exports `Component` (and optionally `loader`, `ErrorBoundary`).
  The stubs use `path: '<x>/*'` with one page; replace it with nested routes as above.
- Route errors fall back to `RouteErrorBoundary` (the shell stays visible). Pending UI is global.
- Heavy libraries (`@xyflow/react`, `echarts`, `d3-*`) are put in named chunks by `vite.config.ts`;
  import them only from lazy route modules.

## 4. Mock handlers and seeded data

Create `packages/mock-server/src/<name>/handlers.ts`:

```ts
import { http, HttpResponse, type AnyHandler } from 'msw';
import { apiRoute, errorResponse, maskCustomer } from '../middleware/index.ts';
import { getCustomer, getCustomerById, CUSTOMER_COUNT, cityAt, tierAt } from '../db/index.ts';

export const handlers: AnyHandler[] = [
  http.get<{ id: string }>(
    '*/api/customers/:id',
    apiRoute<{ id: string }>({ permission: 'customers:read' }, ({ params, session, url }) => {
      const customer = getCustomerById(params.id);
      return customer ? HttpResponse.json(maskCustomer(customer, session)) : errorResponse(404, 'not_found', 'No such customer');
    }),
  ),
];
```

- Always use the `*/api/...` pattern (works under `/atlas-cdp/` and in Node tests).
- `apiRoute({ permission })` adds latency (dev panel), `?fail=network|<status>` and the error rate,
  401/403 checks, and gives you `session` and `url`. Use `permission: null` for public endpoints.
- Errors use `errorResponse(status, code, message)`; the client turns them into `ApiError { kind: 'http' }`.
- Seeded data (`src/db`): `CUSTOMER_COUNT` (100,000), `getCustomer(index)`, `getCustomerById(id)`,
  `customerIdAt(index)`, `indexOfCustomerId(id)`, cheap filter fields `cityAt(i)` / `tierAt(i)`,
  `getCustomerEvents(id)`, `updateCustomer(id, patch)`, `createLiveEvent(now)`, and `rngFor(seed)`
  for your own deterministic data. Keep big data lazy (generate by index).
- Realtime: `import { publish } from '../realtime/index.ts'` then `publish('pipeline-run:pip_1', payload)`
  sends to every client subscribed to that topic, with per-topic `seq` numbers.
- Put shared request/response schemas in `packages/domain/src/<name>/` so client and mock agree.

## 5. Calling the API (`HttpClient`) and query keys

```ts
// features/segments/api.ts
import { queryOptions } from '@tanstack/react-query';
import type { HttpClient } from '@/shared/api/http-client.ts';
import { SegmentSchema, SegmentListSchema } from '@atlas/domain/segments';

export const segmentKeys = {
  all: ['segments'] as const,
  lists: () => [...segmentKeys.all, 'list'] as const,
  list: (filters: { q: string }) => [...segmentKeys.lists(), filters] as const,
  detail: (id: string) => [...segmentKeys.all, 'detail', id] as const,
};

export const segmentListQuery = (http: HttpClient, filters: { q: string }) =>
  queryOptions({
    queryKey: segmentKeys.list(filters),
    queryFn: ({ signal }) => http.get('/segments', SegmentListSchema, { query: filters, signal }),
  });
```

In a component: `const http = useHttpClient(); const query = useQuery(segmentListQuery(http, filters));`

- `http.get/post/put/patch/delete(path, schema, { query, signal, headers })`. Every response is
  parsed with your zod schema; for 204 use `z.undefined()`.
- Failures throw `ApiException` (has `.apiError`); use `toApiError(e)` from
  `@/shared/api/api-exception.ts` to get the `ApiError` union (`network | http | validation | aborted`).
  `query.error` is typed as `ApiException` (module augmentation in `app/query-client.ts`).
- Always pass the query `signal` so stale requests are cancelled.
- Keys: `[feature, 'list' | 'detail' | ..., params]`, general to specific, one factory per feature.
  App-level keys are in `@/shared/api/query-keys.ts`. Invalidate by prefix.
- Defaults: `staleTime` 30 s, no retry on 4xx/validation/abort, up to 2 retries otherwise.

## 6. Real time (`RealtimeClient`)

```ts
import { createBatcher } from '@atlas/domain';
import { animationFrameScheduler } from '@/shared/realtime/schedulers.ts';
import { useRealtimeTopic, useRealtimeStatus } from '@/shared/realtime/hooks.ts';

const batcher = createBatcher({ scheduler: animationFrameScheduler, maxWaitMs: 250, onFlush: (events) => store.getState().addMany(events) });
useRealtimeTopic('events', { onEvent: (e) => batcher.push(e.payload), onSnapshot: (s) => store.getState().reset(s.data) });
const status = useRealtimeStatus(); // 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'
```

- The shell connects once when signed in. `useRealtimeClient()` gives the client
  (`subscribe`, `requestSnapshot`, `getStats`, `onStatusChange`).
- The client re-subscribes and requests a snapshot after reconnect and after a sequence gap; payloads
  are `unknown`: parse them with zod. The `events` topic carries `CustomerEvent` objects
  (snapshot data: `{ totalEvents, byChannel, byType, recent }`).
- Never `setState` per message: push into a batcher and a ring buffer (`RingBuffer` from `@atlas/domain`).
- Dev panel controls: event rate (1-500/s), drop rate (creates gaps), "drop the live connection".

## 7. State

Redux (global, `@/app/store/hooks.ts`): `useAppSelector`, `useAppDispatch`, `useHasPermission(p)`,
`useFlag(key)`. Slices: `session`, `flags`, `notifications` (`addToast({ title, description, tone })`),
`preferences`. Do not add slices in Stage 2; keep feature state in a Zustand store in your folder,
URL state in search params, server state in TanStack Query. Domain helpers: `createHistory` (undo/redo),
`createBatcher`, `RingBuffer`, `hasCycle`, `topologicalSort`, `connectedComponent`, `wouldCreateCycle`,
`Result`, `assertNever`, branded ids (`makeSegmentId` ...).

## 8. Design system (`@atlas/ui`)

`import { ... } from '@atlas/ui'`:
Button, IconButton (required `label`), Input, Textarea, Select (generic value type), Combobox,
Checkbox, Switch, RadioGroup + RadioGroupItem, Label, FormField (render prop with ids/ARIA),
Dialog (+ Trigger, Content, Title, Description, Footer, Close), Sheet (+ Content side start/end),
Popover (+ Trigger, Content, Anchor, Close), Tooltip (+ TooltipProvider, already in the app),
DropdownMenu (+ Trigger, Content, Item, RadioGroup, RadioItem, Label, Separator), Tabs (+ List, Trigger,
Content), Badge (tones), Card (+ Header, Title `as`, Description, Content, Footer), Skeleton, Spinner,
Toaster (app-owned), EmptyState, ErrorState, Breadcrumbs (`renderLink`), Pagination (+ `pageCount`),
Kbd, VisuallyHidden, ScrollArea, Separator, Command (+ Input, List, Empty, Group, Item, Separator),
DataTable (`useDataTable`, `DataTable`, `DataTableToolbar`, `DataTableColumnToggle`, `DataTableGrid`
with `virtual` and `totalRowCount`, `DataTableSelectionSummary`, `createDataTableColumnHelper`,
`selectionColumn`; TanStack Table v9), `cn`, `applyBrandColor`, `Direction`.

Use token classes (`bg-surface`, `text-muted-foreground`, `bg-primary`, `border`, `rounded-md`) and
logical properties (`ms-`, `pe-`, `start-`, `text-start`, `rtl:` variant). Missing primitive? Build it
in your feature folder and list it under "promote to packages/ui" in your report.

## 9. i18n

Each feature ships `locales/en.json` and `locales/ar.json`; they load automatically as namespace
`<feature id>`. Use `const { t } = useTranslation('segments'); t('builder.addRule')` or
`t('segments:builder.addRule')`. Shell texts are in `common` (`t('errors.retry')`). A test checks that
English and Arabic have the same keys. Format numbers and dates with `Intl` and `i18n.language`.

## 10. Permissions and flags

Permissions: `customers:read|write`, `pii:read`, `identity:read|write`, `segments:read|write`,
`pipelines:read|write`, `dashboard:read`, `copilot:use`, `learn:read`, `flags:write`
(roles in `@atlas/domain` `ROLE_PERMISSIONS`). Flags: `copilot`, `identity-canvas`, `pipeline-run`,
`segment-wizard`, `brand-theming`. UI: `useHasPermission`, `useFlag`, guards `RequirePermission`,
`RequireFlag`. Server: `apiRoute({ permission })` returns 403; mask PII with `maskCustomer`.

## 11. Tests

- Unit (domain): plain Vitest, `import { describe, it, expect } from 'vitest'`.
- Portal: `src/test/setup.ts` starts the MSW Node server with the real handlers, latency 0,
  `onUnhandledFrame: 'error'`, and resets everything after each test.
- `await renderWithProviders({ route: '/segments', role: 'marketer', language: 'ar' })` from
  `@/shared/test/render.tsx` renders the full app (real store, router, i18n, mock API) and returns
  `{ user, context, router, realtime }`. `realtime` is a `FakeRealtimeClient` (`emit`, `emitSnapshot`,
  `setStatus`). `createTestContext()` gives a store + clients without rendering.
- Override the network: `import { server } from '@atlas/mock-server/node'; server.use(http.get('*/api/x', ...))`.
- Mock settings: `resetSettings`, `updateSettings` from `@atlas/mock-server`.
- Accessibility: Playwright `@axe-core/playwright` (see `e2e/smoke.spec.ts`); component tests can use
  `axe-core` directly like `packages/ui/src/test/axe.ts`.

## 12. Lessons (Stage 2F/2G)

Type in `apps/portal/src/features/learn/types.ts` (`Lesson`, `defineLesson`, `TRACKS`). Write
`features/learn/lessons/<track>/<slug>.lesson.tsx` with `export default defineLesson({ ... })`; the
registry (`features/learn/registry.ts`) finds it by glob and checks the id prefix and uniqueness.

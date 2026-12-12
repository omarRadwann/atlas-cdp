# 3. Identity graph  (route: /atlas-cdp/identity)

> One person can show up as many emails, phones, devices, cookies and loyalty cards. A CDP
> (customer data platform) has to decide which of these belong to the same human. This is called
> **identity resolution**. This page draws that decision as a graph: people on one side,
> identifiers on the other, and a line between them with a confidence (how sure we are) and a
> source (where the link came from, for example a login or a CRM import). A data steward uses it
> to see why two profiles look linked, and to **merge** (two profiles are one person) or
> **split** (one profile is really two people). The feature has three screens: a picker, one
> person's neighbourhood, and a 5,000-node "Large sample" that exists to compare a DOM renderer
> with a canvas renderer.

Identity resolution in plain words:

- A **person node** is a profile (`customerId` like `cus_000001`).
- An **identifier node** is one way to recognise someone: email, phone, device, cookie or loyalty card.
- The graph is **bipartite**: every edge joins one person to one identifier. Two people are
  "linked" when they share an identifier (a home tablet, a family loyalty card).
- A **merge** moves all identifiers of person B onto person A and removes B.
- A **split** moves chosen identifiers of A to a new profile.
- Confidence under 60% is drawn as a dashed line ("weak link", `WEAK_LINK = 0.6` in
  [node-style.ts](../../apps/portal/src/features/identity-graph/model/node-style.ts)).

## Try it now

Start the app at `http://localhost:5173/atlas-cdp/`, sign in as **Admin** (pick the radio, press
"Sign in"), open **Identity graph** in the side nav.

1. You land on `/identity`: a "Customer id" field and example links (`cus_000001`, `cus_000004`,
   `cus_000007`, `cus_000028`). Type `abc` and press "Open graph": an inline error appears, no request
   is sent (checked with a regex in the form). Now type `cus_000001` and submit.
2. The URL becomes `/identity/cus_000001`. Watch the Network tab: one `GET /api/identity/cus_000001?depth=4`.
   The heading says "Omar Khoury (cus_000001)" and you see 16 nodes (React Flow cards) and 15 links.
3. Click a person card (for example "Priya Hughes"). The URL gets `?node=idn_person_050001` and the right
   panel shows facts and her 7 links, each with a confidence badge and a source ("Login", "CRM import",
   "Device graph"...). Selecting does not add a back-button entry (it uses `replace`).
4. Click "Expand" in the panel. One request: `GET /api/identity/node/idn_person_050001/neighbors`.
   A toast says "Nodes added: 0" (depth 4 already contained everything). Click "Expand" again within a
   minute: no request, the answer comes from the query cache.
5. Click "Merge…". The dialog says "Omar Khoury will be merged into Priya Hughes." Press "Merge".
   A `POST /api/identity/merge` goes out, a toast says "Profiles merged", and the graph drops to 15 nodes.
   Look at the toolbar: the Undo button tooltip now says "Undo: Merge Omar Khoury into Priya Hughes".
6. Click somewhere neutral, press `Ctrl+Z`. A `POST /api/identity/split` goes out (the undo is a split that
   re-creates Omar with the same id) and the graph returns to 16 nodes. Press `Ctrl+Shift+Z` (or `Ctrl+Y`) to redo
   (a merge again).
7. Select "Omar Khoury", press "Split…", tick two identifiers, press "Split". A new profile appears (17 nodes).
8. Toolbar: change "4 hops" to "2 hops" (new request with `?depth=2`, 8 nodes), then switch Force / Radial / Layered
   (only the URL changes: `layout=radial`, `layout=dagre`; no request). Switch "React Flow (DOM)" to "Canvas".
9. Keyboard only: focus a card, press `Space` (select), then the arrow keys (the focus jumps to the nearest card in
   that direction), `Enter` (expand), `Escape` (clear). Only one card is a tab stop.
10. Press the language button ("العربية"). The page flips to RTL. Open `?layout=dagre`: the root is now on the right.
11. Open the "Large sample" tab (`/identity/sample`). Watch "Layout running, step N" count up while the page stays
    responsive, and the perf panel (FPS, nodes, links, "Layout runs in: Web Worker").
12. Switch to another browser tab and back (or change the tab visibility): the FPS row shows "paused, tab hidden"
    while hidden.

The canvas now draws in the dev server too (it used to stay blank there). See "Fixed since the first walk-through" below.

## What is on the screen

The identity feature is a layout route with three child routes
([index.ts](../../apps/portal/src/features/identity-graph/index.ts)). The nav entry needs `identity:read`.

**Shared frame** — `IdentityLayout.tsx` in routes
([IdentityLayout.tsx](../../apps/portal/src/features/identity-graph/routes/IdentityLayout.tsx)):
- Title and description, a "Mock data" badge, and two tab links: "One person" and "Large sample".
- The "Large sample" tab is hidden when the feature flag `identity-canvas` is off (read with `useFlag`).

**Screen A: picker** (`/identity`) — [IdentityIndexRoute.tsx](../../apps/portal/src/features/identity-graph/routes/IdentityIndexRoute.tsx)
- Card with one uncontrolled input + `FormData`, regex `^cus_\d{6}$`, an `aria-invalid` error, example links.

**Screen B: one person** (`/identity/:customerId`) — [NeighbourhoodRoute.tsx](../../apps/portal/src/features/identity-graph/routes/NeighbourhoodRoute.tsx)
top to bottom:
- Heading: "Name (customerId)".
- Toolbar (`role="toolbar"`):
  - Node search — [NodeSearch.tsx](../../apps/portal/src/features/identity-graph/components/NodeSearch.tsx) (own ARIA combobox, ranked, max 8 results).
  - Depth select (1 to 6 hops, `MAX_NEIGHBOURHOOD_DEPTH = 6`).
  - Layout segmented control: Force / Radial / Layered — [SegmentedControl.tsx](../../apps/portal/src/features/identity-graph/components/SegmentedControl.tsx).
  - Renderer segmented control: React Flow (DOM) / Canvas.
  - Undo, Redo, Reload from server (`IconButton`s).
- Notices: a warning when the server says `truncated`; a line "Emails and phones are masked..." when the role has no `pii:read`.
- The stage — [RendererStage.tsx](../../apps/portal/src/features/identity-graph/components/RendererStage.tsx): a fixed-height box with a `Suspense` spinner while the lazy renderer loads.
  - React Flow renderer: [FlowRenderer.tsx](../../apps/portal/src/features/identity-graph/renderers/flow/FlowRenderer.tsx), custom cards in [IdentityFlowNode.tsx](../../apps/portal/src/features/identity-graph/renderers/flow/IdentityFlowNode.tsx), edges with a confidence label in [ConfidenceEdge.tsx](../../apps/portal/src/features/identity-graph/renderers/flow/ConfidenceEdge.tsx), a MiniMap and zoom Controls.
  - Canvas renderer: [CanvasRenderer.tsx](../../apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx) with buttons for zoom in, zoom out and fit.
- Details panel (right, 20rem wide on large screens) — [DetailsPanel.tsx](../../apps/portal/src/features/identity-graph/components/DetailsPanel.tsx): type, name, facts, a list of links sorted by confidence (click one to focus that node), and action buttons: Expand, Merge…, Split….
- Legend — [Legend.tsx](../../apps/portal/src/features/identity-graph/components/Legend.tsx): node types (colour and shape) and strong/weak line styles.
- Dialogs: [MergeDialog.tsx](../../apps/portal/src/features/identity-graph/components/MergeDialog.tsx), [SplitDialog.tsx](../../apps/portal/src/features/identity-graph/components/SplitDialog.tsx) (a checkbox list of the person's identifiers).
- States: skeleton while loading; `EmptyState` for 404 (`not_found` or `merged`); `ErrorState` with Retry for other errors.

**Screen C: large sample** (`/identity/sample`) — [SampleRoute.tsx](../../apps/portal/src/features/identity-graph/routes/SampleRoute.tsx)
- Heading and intro, toolbar: search, size select (500 / 1000 / 2000 / 5000), renderer toggle, a "Draw only what is on screen" switch (React Flow only), "Show performance" switch, "Stop layout" / "Restart layout" button.
- A status line (`role="status"`): "Layout running, step N." or "Layout finished after N steps." When React Flow is chosen and the sample is larger than 2,000 nodes: "React Flow shows 2,000 of 4,998 nodes. Switch to Canvas to see all of them."
- Stage with the perf panel on top of it — [PerfPanel.tsx](../../apps/portal/src/features/identity-graph/components/PerfPanel.tsx).
- Details panel and legend (same components as screen B, but no merge or split here).

## Requests to the back end

Base URL in the browser: `/atlas-cdp/api/...` (MSW in a service worker answers; there is no network
call to a real server). The code uses `/identity/...` relative to the `HttpClient`. All handlers are in
[handlers.ts](../../packages/mock-server/src/identity-graph/handlers.ts), wrapped by `apiRoute`
(adds latency 150-600 ms by default, permission check, failure injection).

| When (user action) | Method + URL | Permission | Sends | Returns (shape, 1 line) | Query key / cache |
|---|---|---|---|---|---|
| Open `/identity/cus_000001` | `GET /api/identity/cus_000001?depth=4` | `identity:read` | `depth` (page default 4, 1 to 6) | `{ rootId, depth, truncated, graph: { nodes, edges } }` | `['identity-graph','neighbourhood',{customerId,depth}]`, `staleTime: Infinity`, no refetch on focus |
| Change "hops" | same URL with `?depth=2` | `identity:read` | new `depth` | same shape | new key (depth is in the key), so a new request |
| Reload button | refetch of the same key | `identity:read` | nothing | same shape; replaces the working copy and clears history | `query.refetch()` |
| "Expand" on a node | `GET /api/identity/node/:id/neighbors` | `identity:read` | node id in path | `{ nodeId, graph }` (the node, direct neighbours, edges) | `['identity-graph','neighbors',nodeId]`, `staleTime: 60_000` |
| Confirm Merge | `POST /api/identity/merge` | `identity:write` | `{ keepId, mergeId }` | `{ patch, moved: [ids], shared: [ids] }` | none (mutation), then `invalidateQueries(['identity-graph'], { refetchType: 'none' })` |
| Confirm Split | `POST /api/identity/split` | `identity:write` | `{ personId, move: [ids], keepShared?, target? }` | `{ patch, target: PersonNode }` | same as merge |
| Undo of a merge | `POST /api/identity/split` | `identity:write` | `{ personId: keepId, move: moved, keepShared: shared, target: <the merged person> }` | same as split | mutation, then mark stale |
| Redo of a merge | `POST /api/identity/merge` | `identity:write` | the original merge body | merge response | mutation, then mark stale |
| Undo of a split | `POST /api/identity/merge` | `identity:write` | `{ keepId: personId, mergeId: target.id }` | merge response | mutation, then mark stale |
| Open "Large sample" | `GET /api/identity/sample?size=5000` | `identity:read` | `size` (500, 1000, 2000, 5000; server allows 50 to 10,000) | `{ nodes: [{id,type,label}], links: [[sourceIdx,targetIdx,confidence]] }` | `['identity-graph','sample',size]`, `staleTime: 5 * 60_000`, no refetch on focus |

What I saw in the browser (Admin, depth 4, `cus_000001`): the neighbourhood body has keys
`rootId, depth, truncated, graph{nodes,edges}`; the sample for 5000 returned `nodes[4998]` and `links[4364]`
(the server never cuts a person off from their identifiers, so it can return slightly fewer than 5,000).
In Playwright each request appears twice in the request log (page and service worker); there is only one response.

Details worth knowing:

- **Cancelling.** `queryFn` passes the TanStack `signal` to `HttpClient`, so leaving the page aborts the request.
  An aborted request shows no error text (`error.kind === 'aborted'`).
- **Why `staleTime: Infinity` for the neighbourhood.** The data is copied into an editable store. A background
  refetch would replace the user's working copy and wipe the undo history.
  Defined in [api.ts](../../apps/portal/src/features/identity-graph/api.ts).
- **No refetch after a change.** `markStale()` uses `refetchType: 'none'`: the cache is marked stale, so the *next*
  visit refetches, but the open graph is not touched.
- **Pessimistic merge/split, optimistic undo/redo.** A merge waits for the server's patch before the screen changes.
  Undo and redo change the screen first, then send the call, and roll back if it fails.
- **Errors from the server** (all seen by calling the API as Admin):
  - `400 bad_request` — body is not `{ keepId, mergeId }`.
  - `422 same-person`, `422 empty-selection`, `422 not-linked`, `422 not-a-person` — domain refusals; the `code` is the error kind.
  - `409 already-exists`, `404 not-found` for the other domain errors.
  - `404 not_found` — unknown customer (`cus_999999`, or `abc`): the page shows "No customer with this id."
  - `404 merged` — a profile that was merged away. I got it in the same session by merging Omar into Priya, then
    going back to the picker and opening `cus_000001` again (SPA navigation).
  - `500 injected` — from the Developer panel's error rate or `?fail=500` on the URL.
  - Depth above 6 is clamped by the server (`?depth=99` returned `depth: 6`).
- **Toasts on failure.** With the error rate at 100%: merge shows "The merge failed" and the graph stays as it was;
  undo shows "Undo failed and was rolled back" and the graph goes back to the merged state.
- **Route order pitfall.** In the mock server, `/api/identity/sample` is registered before
  `/api/identity/:customerId`, otherwise "sample" would be read as a customer id.
- **No WebSocket and no polling** in this feature.
- **Latency and failures.** Open the Developer panel (gear icon in the header, label "Developer panel"): minimum and
  maximum latency, error rate, event rate, dropped events, and the feature flags (including `identity-canvas`).

## Component tree

```
IdentityLayout.tsx                       (layout route: title, tabs, <Outlet/>)
├─ IdentityIndexRoute.tsx                (/identity: form + example links)
├─ NeighbourhoodRoute.tsx                (/identity/:customerId)
│  ├─ NodeSearch.tsx
│  ├─ Select (depth), SegmentedControl x2, IconButton x3
│  ├─ RendererStage.tsx                  (Suspense + RENDERERS[rendererId].Component)
│  │  ├─ FlowRenderer.tsx                (renderer "react-flow")
│  │  │  ├─ IdentityFlowNode.tsx         (PersonFlowNode, IdentifierFlowNode)
│  │  │  ├─ ConfidenceEdge.tsx
│  │  │  └─ MiniMap, Controls, Background (from @xyflow/react)
│  │  └─ CanvasRenderer.tsx              (renderer "canvas")
│  │     ├─ draw.ts (planFrame, drawGraph)   camera.ts   hit-test.ts
│  ├─ DetailsPanel.tsx
│  ├─ Legend.tsx
│  ├─ MergeDialog.tsx
│  └─ SplitDialog.tsx
└─ SampleRoute.tsx                       (/identity/sample; flag-guarded)
   ├─ NodeSearch, Select (size), SegmentedControl, Switch x2, Stop/Restart button
   ├─ RendererStage.tsx -> FlowRenderer | CanvasRenderer
   ├─ PerfPanel.tsx                      (fed by useFps + onStats + useForceLayout)
   ├─ DetailsPanel.tsx
   └─ Legend.tsx
```

Hooks and helpers used by the routes:
[useIdentityActions.ts](../../apps/portal/src/features/identity-graph/hooks/useIdentityActions.ts),
[useLayoutPositions.ts](../../apps/portal/src/features/identity-graph/hooks/useLayoutPositions.ts),
[useForceLayout.ts](../../apps/portal/src/features/identity-graph/hooks/useForceLayout.ts),
[useFocusNode.ts](../../apps/portal/src/features/identity-graph/hooks/useFocusNode.ts),
[useThemeColors.ts](../../apps/portal/src/features/identity-graph/hooks/useThemeColors.ts),
[useFps.ts](../../apps/portal/src/shared/perf/useFps.ts).

## Where the state lives

| State | Lives in (URL / TanStack Query / Redux / Zustand / local useState / ref) | Why there |
|---|---|---|
| Customer id | URL path `/identity/:customerId` | Deep link and reload work |
| Depth, layout, renderer, selected node (`depth`, `layout`, `renderer`, `node`) | URL search params (`replace: true`) | Shareable link, back button, tests can open a node directly; `replace` keeps selection out of history |
| Sample size, renderer, `virtualize` | URL search params on `/identity/sample` | Same reason |
| Selected node on the sample page | local `useState` in `SampleRoute` | Not worth a URL |
| Server copy of the neighbourhood | TanStack Query (`identityKeys.neighbourhood`) | Caching, loading and error states, abort |
| Editable working copy (graph) + undo/redo history | Zustand store `useExplorerStore` ([store.ts](../../apps/portal/src/features/identity-graph/store.ts)) | Changes in many ways (expand, merge, split, undo); selectors keep re-renders small |
| History engine (`createHistory`, redo label stack) | Closure inside the Zustand store | It is not data; `canUndo`, `canRedo` and labels are copied to state after each step |
| Render graph (`RenderGraph`) | `useMemo` from the store graph | Derived, never stored |
| Node positions (small graphs) | `useLayoutPositions` (state-during-render pattern) | Keeps old positions when the graph grows |
| Node positions (sample) | `useForceLayout` state, streamed from the worker | Worker sends them; React only draws |
| Run id of the worker | `useRef` | Not for rendering; drops stale messages |
| Canvas camera, hover, rAF handle, quadtree | `useRef` in `CanvasRenderer` | Changes many times per second; one rAF redraw instead of re-renders |
| Canvas container size | `useState` + `ResizeObserver` | Needed to size the bitmap |
| Open dialog (`merge` / `split`) | local `useState` in `NeighbourhoodRoute` | Pure UI |
| Focus request (`{ id, nonce }`) | local `useState` | An event passed as data; new `nonce` means "move the camera again" |
| Toasts | Redux (`addToast` in notifications slice) | Shared across the app |
| Permissions and flags (`identity:write`, `pii:read`, `identity-canvas`) | Redux session and flags slices, read by `useHasPermission` / `useFlag` | App-wide |
| FPS number | `useState` in `useFps`, updated once a second | One render per second, not per frame |
| Tab visible or hidden | `useSyncExternalStore` on `document.visibilityState` | External source of truth |

## How it works, step by step

### A. Open a person (`/identity/cus_000001`)

1. Route `/identity/:customerId` lazy-loads `NeighbourhoodRoute.tsx` (code split by the manifest in `index.ts`).
2. The route reads the URL: `depth` (default 4, clamped 1 to 6 by `parseDepth`), `layout` (default `force`),
   `renderer` (default `react-flow`), `node`. Unknown values fall back to the default (`isLayoutId`, `isRendererId`).
3. `useQuery(neighbourhoodQuery(http, customerId, depth))` calls `GET /identity/cus_000001?depth=4`
   (zod-parsed with `NeighbourhoodResponseSchema`).
4. Mock handler: `*/api/identity/:customerId` in `handlers.ts`: `indexOfCustomerId` finds the customer,
   `personIdAt(index)` gives `idn_person_000001`, `neighbourhood(rootId, depth, 200)` walks the graph with BFS
   (`MAX_NEIGHBOURHOOD_NODES = 200`), `maskGraph` hides emails and phones unless the session has `pii:read`.
   The graph is generated from the ids (see
   [graph-store.ts](../../packages/mock-server/src/identity-graph/graph-store.ts)): 100,000 customers, nothing stored.
5. An effect calls `load(query.data)` on the Zustand store. `ready` becomes true when the store's `source` is the
   query data (so you never see the previous person's graph).
6. `fromIdentityGraph(graph)` ([render-graph.ts](../../apps/portal/src/features/identity-graph/model/render-graph.ts))
   converts to the index-based `RenderGraph`.
7. `useLayoutPositions(renderGraph, layoutId, rootId, direction, spacing)` runs the layout strategy and returns a
   `Float32Array` of `[x0, y0, x1, y1, ...]`. `direction` is `i18n.dir()`.
8. `RendererStage` picks `RENDERERS[rendererId].Component` and renders it with the same props.
   The stage has `key={rootId:rendererId}` so a new root or renderer remounts it and React Flow fits the view again.

### B. Merge, undo, redo

1. Select a person, press "Merge…". The dialog lists the other persons already on screen (the first is pre-selected).
   Open "Person to merge in" and pick any of them: the list opens above the dialog, and the note under it changes to the chosen name.
2. "Merge" calls `actions.merge({ keepId, mergeId }, label)` in
   [useIdentityActions.ts](../../apps/portal/src/features/identity-graph/hooks/useIdentityActions.ts).
3. `useMutation` calls `mergeIdentities` (`POST /identity/merge`). The mock handler validates with `MergeRequestSchema`,
   calls `mergeInStore`, which uses the pure `mergePersons` from
   [graph-ops.ts](../../packages/domain/src/identity-graph/graph-ops.ts) on a small local graph and writes the returned
   patch into an in-memory overlay. It answers `{ patch, moved, shared }`.
4. `onSuccess`: `mergeCommand(label, body, response)` ([commands.ts](../../apps/portal/src/features/identity-graph/commands.ts))
   builds a command with `apply` (apply the patch), `revert` (apply the inverted patch) and the server effect for each
   direction. The store's `commit` runs it through `createHistory`. A toast shows, the queries are marked stale.
5. Undo (button or `Ctrl+Z`, ignored while typing in a field): `store.undo()` reverts locally at once and *returns*
   the effect (a `split` with `target` = the merged person, same id). The hook sends it with `runEffect`.
   If the call fails, `store.rollback('undo')` puts the graph back and a toast says "Undo failed and was rolled back".
6. Redo is the same in the other direction. While any call is running (`busy`), undo and redo are ignored, so two quick
   clicks cannot send calls out of order.

### C. Large sample with the worker

1. `SampleRoute` reads `size`, `renderer` (default `canvas`), `virtualize` from the URL and calls
   `useQuery(sampleQuery(http, size))`: `GET /identity/sample?size=5000`.
2. `fromSample(data, RENDERERS[rendererId].maxNodes)` builds the `RenderGraph` (cap 2,000 for React Flow, 10,000 for canvas).
3. `useForceLayout(graph)` ([useForceLayout.ts](../../apps/portal/src/features/identity-graph/hooks/useForceLayout.ts)):
   - effect 1 creates the port with `createLayoutPort()` (a real `Worker`, or the same engine on the main thread);
   - effect 2 bumps `runId`, resets positions to a spiral and posts `{ type: 'start', runId, nodeCount, links, ticksPerMessage: 3 }`.
     The links are packed into one `Float32Array` of `[source, target, confidence]` triples and **transferred** (no copy).
4. The worker ([layout-engine.ts](../../apps/portal/src/features/identity-graph/worker/layout-engine.ts)) builds a stopped
   d3-force simulation, then loops: 3 ticks, post a **new** `Float32Array` of positions (transferred), `setTimeout(0)`
   so a `stop` message can get in. It ends when the simulation cools or after `MAX_TICKS = 600`.
   I saw "Layout finished after 300 steps."
5. The hook ignores messages whose `runId` is not the current one. Each `positions` message is one `setState`, which
   re-renders the page and gives the canvas new positions.
6. `CanvasRenderer` rebuilds its quadtree only when a new positions array arrives, then schedules **one** `requestAnimationFrame` draw.
   `invalidate` schedules a frame only when `frameRef.current` is empty, so the unmount cleanup must both cancel the frame
   **and** set `frameRef.current = null` (see "Fixed since the first walk-through").
7. `useFps(showStats)` reads FPS once a second. `onStats` from the canvas (nodes drawn, links drawn, draw ms) is copied
   into state at most every 500 ms.

## Patterns and best practices here

Renderer Strategy (the "swap by id" idea):
- **`GraphRendererProps` contract** → [renderers/types.ts](../../apps/portal/src/features/identity-graph/renderers/types.ts): both
  renderers take `graph`, `positions`, `selectedId`, `onSelect`, optional `onExpand`, `focusRequest`, `label`,
  `virtualize`, `onStats`. Liskov substitution: swapping a renderer is changing one prop.
- **Renderer registry** → [renderers/registry.ts](../../apps/portal/src/features/identity-graph/renderers/registry.ts): a
  `Record<RendererId, GraphRendererDefinition>` with `id`, `labelKey`, `maxNodes` (2,000 for `react-flow`, 10,000 for
  `canvas`) and a `React.lazy` component. `satisfies` makes the compiler check every id has an entry. Each renderer is its own chunk.
  `isRendererId` narrows a URL string to the union type.
- **`RendererStage`** → one place that renders `RENDERERS[id].Component` inside a local `Suspense`. The toolbar stays usable while a chunk loads.

Layout Strategy:
- **`LayoutStrategy`** → [layout/types.ts](../../apps/portal/src/features/identity-graph/layout/types.ts): one method,
  `layout(input): Float32Array`. Input is node count, index links, root index, direction (`ltr` / `rtl`), spacing
  (`cards` or `dots`) and optional `previous` positions.
- **Registry** → [layout/registry.ts](../../apps/portal/src/features/identity-graph/layout/registry.ts): `LAYOUTS = { force, radial, dagre }`.
  A new layout is one file and one line (open/closed principle).
- The three layouts:
  - **Force** ([force.ts](../../apps/portal/src/features/identity-graph/layout/force.ts)): d3-force physics. Links pull (stronger for surer
    links), many-body repulsion (Barnes-Hut approximation, O(n log n)), collision, weak x/y forces. Synchronous version runs
    300 ticks (`SYNC_TICKS`); the worker runs the same simulation in small steps. Not stable: small changes can move many nodes.
  - **Radial** ([radial.ts](../../apps/portal/src/features/identity-graph/layout/radial.ts)): BFS depth drawn as rings around the root. Ring 1 = the person's own
    identifiers, ring 2 = people who share one of them. Angles run the other way in RTL.
  - **Layered / dagre** ([dagre.ts](../../apps/portal/src/features/identity-graph/layout/dagre.ts)): the dagre library ranks nodes into columns. Dagre needs directed edges, so each link points from the
    node nearer the root outward (BFS depth from [layers.ts](../../apps/portal/src/features/identity-graph/layout/layers.ts)). `rankdir` is `LR`, or `RL` in Arabic. The URL value is `dagre`; the label is "Layered".
- **Keep the mental map** → `useLayoutPositions` seeds a new layout with the old positions (same layout only), so "Expand" does not reshuffle the screen.
- **State-during-render pattern** → `useLayoutPositions` stores its last inputs and result in state and recomputes in render when an input changed. `useMemo` could not see its own previous result.

Rendering performance:
- **Index-based `RenderGraph` + `Float32Array` positions** → [render-graph.ts](../../apps/portal/src/features/identity-graph/model/render-graph.ts): data-oriented design, cheap to transfer to a worker and cheap for a canvas loop.
- **Web Worker with typed protocol** → [protocol.ts](../../apps/portal/src/features/identity-graph/worker/protocol.ts): discriminated unions for messages, type guards on `unknown` data, a `runId` on every message, transferable buffers.
- **Adapter / graceful degradation** → [layout-client.ts](../../apps/portal/src/features/identity-graph/worker/layout-client.ts): same `LayoutPort` interface for a worker and for a main-thread fallback (used in tests, where there is no `Worker`). The perf panel shows which one runs.
- **Dependency injection in the engine** → `createLayoutEngine({ post, schedule })` runs in a worker, on the main thread and in unit tests.
- **Quadtree hit testing** → [hit-test.ts](../../apps/portal/src/features/identity-graph/renderers/canvas/hit-test.ts): a canvas is one bitmap and cannot tell what was clicked.
  Convert the mouse position from screen to world coordinates with the camera, then `tree.find(x, y, radius)` (d3-quadtree) returns the nearest node, about O(log n) instead of checking all 5,000.
  Built once per positions array, not per mouse move.
- **Viewport culling** → `planFrame` in [draw.ts](../../apps/portal/src/features/identity-graph/renderers/canvas/draw.ts): only nodes inside the visible world rectangle (plus a margin) are drawn, and links with at least one visible end.
- **Level of detail (LOD)** → same file: below `SHAPE_ZOOM = 0.9` nodes are tiny squares (`fillRect`, the cheapest call); from there on each type gets its own shape (colour is not the only cue);
  labels only from `LABEL_ZOOM = 1.8`, at most `MAX_LABELS = 150`; selected and hovered nodes always get a label.
- **Batching** → one path and one `fill()` per node type; one `stroke()` per link style (sure / weak).
- **Pure planning function** → `planFrame` needs no canvas, so it is unit tested (`__tests__/canvas.test.ts`).
- **Refs for per-frame values** → camera, hover and frame handle are refs; a mouse move schedules one rAF draw instead of re-rendering the tree.
- **"Latest props" ref** → `latest.current` updated in a layout effect, so rAF and DOM listeners created once never read stale props.
- **Non-passive wheel listener** → added with `addEventListener('wheel', ..., { passive: false })` because React's `onWheel` is passive and `preventDefault()` would not stop page scroll.
- **Device pixel ratio** → the bitmap is `size * devicePixelRatio`, drawn with a scale transform.
- **React Flow virtualization** → `onlyRenderVisibleElements={virtualize}` (the sample's switch).
- **`nodeTypes` at module scope** → defining them inside the component would remount every node each render (marked PITFALL in `FlowRenderer.tsx`).
- **`withSelection`** → [flow-model.ts](../../apps/portal/src/features/identity-graph/renderers/flow/flow-model.ts) copies only the selected and active node objects, so memoized nodes do not re-render.
- **Measuring honestly** → [useFps.ts](../../apps/portal/src/shared/perf/useFps.ts): rAF-based FPS, updated once a second; `useSyncExternalStore` on the Page Visibility API;
  while the tab is hidden the meter is stopped and the panel says "paused, tab hidden" (the browser pauses rAF in background tabs, so a number would be misleading).
  When the tab comes back, a new meter starts so hidden time never enters a reading.
- **Throttled stats** → `SampleRoute.onStats` copies canvas stats into state at most every 500 ms.

State and data:
- **Query key factory + `queryOptions`** → `identityKeys` and `neighbourhoodQuery`, `neighborsQuery`, `sampleQuery` in `api.ts`. Components never know URLs (Repository pattern).
- **Server state vs client state** → TanStack Query holds the server copy; Zustand holds the editable copy.
- **`load` is idempotent** → ignores the same response twice (`get().source === response`), so React Strict Mode's double effects are safe.
- **Command pattern with effects as data** → `patchCommand`, `mergeCommand`, `splitCommand` in `commands.ts`; the command never calls `fetch`; `IdentityEffect` (`{ type: 'merge' | 'split', body }`) is sent later by `runEffect`.
- **Invertible patches** → `GraphPatch` carries full objects in `removeNodes` / `removeEdges`, so `invertPatch` just swaps add and remove ([graph-ops.ts](../../packages/domain/src/identity-graph/graph-ops.ts)).
- **Result type** → `mergePersons` / `splitPerson` return `Result` (`ok` or `err`) for expected failures; handlers map the error kind to 404, 409 or 422.
- **BFS with limits** → `expandNeighbourhood` walks by levels up to `depth` and `maxNodes`. BFS keeps the nearest nodes when it cuts; the response says `truncated`.
- **Pessimistic vs optimistic** → merge and split wait for the server; undo and redo are instant with rollback.
- **Zustand arrow properties** → actions are arrow-function properties (not methods) so detached selectors are safe (PITFALL comment in `store.ts`).
- **`useCallback` / `useMemo` on the actions hook** → the functions reach memoized renderer nodes through context.

Types and contracts:
- **zod as the single contract** → [schema.ts](../../packages/domain/src/identity-graph/schema.ts): `IdentityNodeSchema` is a `z.discriminatedUnion('kind', ...)` (`person` / `identifier`), branded ids, request and response schemas shared by the client and the mock server.
- **No `any`**: `unknown` plus guards (`isFromWorkerMessage`, `isToWorkerMessage`).

Accessibility and i18n:
- **Roving tabindex** → only the active node card has `tabIndex={0}`; arrows move spatially (see next section).
- **ARIA combobox** → `NodeSearch`: focus stays in the input, `aria-activedescendant` points to the active option.
- **`role="application"` + live region** → canvas: help text via `aria-describedby`, `aria-live="polite"` announces "Selected Phone: +971 ...".
- **`aria-live="off"`** on the perf panel (numbers change every second).
- **Logical CSS** (`ms-auto`, `start-2`, `ps-7`) and `mirrorInRtl` on the undo/redo icons.

Keyboard navigation (spatial):
- [keyboard-nav.ts](../../apps/portal/src/features/identity-graph/model/keyboard-nav.ts): for an arrow key, look at every other node inside a 90 degree cone around that direction;
  score = distance along the direction + 2 x sideways distance; lowest wins. O(n) per key press.
- React Flow: `Space`/click selects, arrows move focus and the camera, `Enter` expands, `Escape` clears. I counted one node button with `tabindex="0"`.
- Canvas: arrows move to the nearest node (starting from the node nearest the centre if nothing is selected); `Shift` + arrows pan (60 px steps);
  `+` / `=` zoom in, `-` zoom out (factor 1.25); `0` fit; `Enter` expand; `Escape` clear. Same keys as printed in the help text.
- Page level: `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` or `Ctrl/Cmd+Y` redo, never while typing in an input, textarea or select.

RTL:
- The graph area is always `dir="ltr"`: a drawing is a picture in world coordinates. Mirroring with CSS would also flip
  the MiniMap and controls but add no meaning.
- Instead, layouts with a reading direction mirror themselves: layered uses `rankdir: 'RL'` and radial reverses the angle.
  I checked it: in Arabic with `?layout=dagre` the root card is at x=914 and its identifiers at x=674 (root on the right).
- Everything around the graph (toolbar, details panel, dialogs) follows the page direction. Confidence is formatted with `Intl.NumberFormat` percent style.
- Text inside node cards follows the page direction.

## Roles: what changes

Checked in the browser with each role. Permissions come from
[permissions.ts](../../packages/domain/src/auth/permissions.ts).

| Role | What they see or can do here |
|---|---|
| Admin | Everything: `identity:read`, `identity:write`, `pii:read`. Sees real emails and phones, "Merge…" and "Split…" buttons, can toggle the `identity-canvas` flag in the Developer panel. |
| Marketer | Has `identity:read` only. Sees the "Identity graph" nav item and the graphs, but emails and phones are masked (for example `o***@post.example`, `•••• 05`) with the note "Emails and phones are masked because your role cannot read personal data." Only "Expand" is shown; the panel says "Your role can look but not merge or split." `POST /identity/merge` and `/split` return `403 forbidden` ("needs the identity:write permission"). The masking happens on the server (`maskGraph`, `maskPatch`, and in `buildSample`). |
| Analyst | Has `identity:read` and `pii:read`, no write. Sees real emails and phones, the "Expand" button and the read-only note. No Merge or Split. Merge API returns 403. (The analyst role does not have `copilot:use`, but that is another chapter.) |
| Viewer | No `identity:read`. The nav item is hidden (nav: Home, Customers, Segments, Live dashboard, Learn). Opening `/identity/cus_000001` directly shows "No access: Your role (Viewer) does not have the permission "identity:read"." with a "Go to home" button, and no request is sent. Calling the API by hand returns `403 forbidden` for all four identity endpoints. |

Also: on a customer profile page, the "Identity graph" button (link built with `identityPath(customer.id)`) is shown only to roles with `identity:read`
([ProfileHeader.tsx](../../apps/portal/src/features/customers/components/customer360/ProfileHeader.tsx)).
UI guards are for experience; the server check is the real one.

## Things to test like a pro

- **Slow network.** Developer panel: raise "Minimum latency" and "Maximum latency". Open a person: you see the spinner and
  skeletons (`aria-busy`). Navigate away while loading: the request is aborted, no error shows.
- **Server errors.** Developer panel: set "Error rate" to 100. Open a person: error state with a Retry button. Open a person first,
  then set the rate and press Merge: the toast "The merge failed" and the graph does not change (pessimistic). Do a good merge, then
  raise the error rate and press Undo: the graph reverts and then rolls back, toast "Undo failed and was rolled back".
- **404 variants.** `/identity/cus_999999` and `/identity/abc`: "No customer with this id." Merge a profile away, go back to the picker
  and open it again: "This person was merged into another profile." Reloading the browser resets the mock overlay (the merge is in memory).
- **Empty / limits.** Split with no box ticked: the Split button is disabled (the "Identifiers to move: 0" line shows).
  Set depth to 6 on a person with shared devices and watch for the "Showing the first N nodes" warning (`truncated`).
  Expand until the view holds 400 nodes: toast "The view is full (400 nodes)".
- **Undo history.** Do merge, split, merge; undo three times; redo three times. Labels on the buttons change each time.
  Change the depth or press Reload: the working copy and history are replaced.
- **Deep link and reload.** Copy `/identity/cus_000001?node=idn_person_050001&layout=radial&renderer=canvas&depth=2` into a new tab:
  the same view opens with that node selected.
- **Back button.** Selecting nodes, layout and depth use `replace`, so Back leaves the page, not the last selection.
  Picking a person from the picker does add a history entry.
- **Keyboard only.** Tab into the graph once, use arrows, `Enter`, `Escape`, `Ctrl+Z`. In the merge dialog: focus is trapped, `Escape` closes and focus returns to the button.
- **Arabic + RTL.** Switch language; check layered and radial layouts mirror, and the toolbar and panel follow the page direction.
- **Dark mode.** The canvas reads colours from CSS variables through `useThemeColors` (`useSyncExternalStore`); switch the theme and the canvas should recolour.
- **Hidden tab.** On `/identity/sample`, switch tabs: "paused, tab hidden". Come back: a dash, then a new FPS number after one second.
- **Compare renderers.** On the sample, choose React Flow with 2,000 nodes and watch the FPS fall; turn on "Draw only what is on screen" and compare.
  I measured 1 FPS for React Flow at 2,000 nodes in headless Chromium (no GPU), so treat numbers as relative, not absolute.
- **Flag off.** Admin: Developer panel, turn off `identity-canvas`. The "Large sample" tab disappears; opening `/identity/sample` by URL shows
  "The large sample is turned off." (From the code; I did not click it.)

Fixed since the first walk-through:

1. **Canvas stayed blank in the dev server.** On `/identity/sample` and on a person with "Canvas" chosen, the canvas had the right size
   but nothing was drawn ("Drawn this frame" stayed at a dash). Proven cause: counting `requestAnimationFrame` calls from
   `CanvasRenderer` showed one request, then one cancel, then nothing. Strict Mode in development mounts, unmounts and mounts again.
   The unmount cleanup cancelled the frame but left its old id in `frameRef.current`. `invalidate` uses
   `frameRef.current ??= requestAnimationFrame(...)`, so it saw "a frame is already scheduled" and never scheduled one again.
   Fix: the cleanup also sets `frameRef.current = null` (a PITFALL comment marks it). Production was not affected (no double mount).
   Test: [canvas-renderer.test.tsx](../../apps/portal/src/features/identity-graph/__tests__/canvas-renderer.test.tsx) renders under
   `<StrictMode>` and after unmount + remount, and checks that a frame is drawn. Now the perf panel shows numbers
   such as "Drawn this frame 4,998 / 4,364" in dev and in the production build.
   I searched the whole repo for the same pattern (timer or rAF refs not reset in cleanup, `??=` scheduling). The other `??=`
   timers (`useLiveValue`, the throttle in the debounce lesson, the domain batcher) reset their handle when they cancel or fire.
   Two small cousins were fixed: `RealtimeClient.disconnect()` now also resets `retryTimer`, and the segment wizard's
   "first render" ref (which Strict Mode's double effect cleared, so focus jumped to the step heading on page load) now compares with the last focused step.
2. **Select inside the Merge dialog opened behind the dialog.** The `Select` list used `--z-dropdown` (40), below the dialog
   overlay `--z-overlay` (50), so Playwright reported "overlay intercepts pointer events". Fix in the design system:
   one ordered z-index scale in [tokens.css](../../packages/ui/src/styles/tokens.css):
   sticky 30 < overlay 50 < modal 60 < **popover 70** < toast 80 < tooltip 90. `--z-dropdown` was renamed `--z-popover`
   and is used by Select, DropdownMenu and Popover (and so Combobox, which is built on Popover). Floating layers sit above the
   modal because they are often opened from inside a dialog or sheet. Tests:
   [layers.test.tsx](../../packages/ui/src/styles/layers.test.tsx) (the order of the scale, and a Select opened in a Dialog uses
   the popover layer) and a new step in [identity-graph.spec.ts](../../apps/portal/e2e/identity-graph.spec.ts) that opens the
   Merge dialog, picks the second person and checks the note.

## Say it in the interview

1. **What is identity resolution?** "A CDP gets many identifiers for the same human: emails, phones, devices, cookies. Identity resolution decides which
   belong together. I model it as a bipartite graph of people and identifiers, with a confidence and a source on every link. Merge and split just move edges."
2. **DOM or canvas?** "React Flow gives real elements, focus, screen reader names and CSS, but every node costs layout, so it is for hundreds of nodes.
   Canvas is one element, so thousands are cheap, but I have to build hit testing, labels and keyboard access myself. Both sit behind one props contract
   and a registry, so the page swaps them with a URL value."
3. **Why a worker for the force layout?** "The physics runs hundreds of ticks over thousands of nodes and would freeze input on the main thread. The worker
   streams positions in small steps as transferable `Float32Array`s, every message has a run id so stale answers are dropped, and the same engine runs on the
   main thread as a fallback."
4. **How do you click a node on a canvas?** "The canvas does not know what it drew. I convert the mouse position to world coordinates with the camera and ask a
   d3 quadtree for the nearest node inside a radius. The tree is rebuilt only when positions change. For speed I also cull what is off screen and drop labels
   and shapes when zoomed out."
5. **How does undo work with a server?** "The server answers a merge with an invertible patch. A command holds the patch and the server call for each direction,
   so undo is a split that re-creates the same person id. Merge is pessimistic because the server may refuse; undo is optimistic and rolls back on failure."
6. **Why Strategy for layouts?** "Force, radial and layered have different code but the same contract: node count and links in, a `Float32Array` of positions out.
   The page picks by id from the URL, and adding a layout is one file and one registry line. For RTL the layouts mirror themselves while the drawing stays LTR."

## Open these files first

1. [NeighbourhoodRoute.tsx](../../apps/portal/src/features/identity-graph/routes/NeighbourhoodRoute.tsx) — the composer: URL state, query, store, layout, renderer, dialogs.
2. [store.ts](../../apps/portal/src/features/identity-graph/store.ts) and [commands.ts](../../apps/portal/src/features/identity-graph/commands.ts) — working copy, history, and the command with a server effect per direction.
3. [renderers/registry.ts](../../apps/portal/src/features/identity-graph/renderers/registry.ts) with [renderers/types.ts](../../apps/portal/src/features/identity-graph/renderers/types.ts) — the renderer Strategy; then [layout/registry.ts](../../apps/portal/src/features/identity-graph/layout/registry.ts) for the layouts.
4. [CanvasRenderer.tsx](../../apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx) with [draw.ts](../../apps/portal/src/features/identity-graph/renderers/canvas/draw.ts) and [hit-test.ts](../../apps/portal/src/features/identity-graph/renderers/canvas/hit-test.ts) — culling, level of detail, quadtree, keyboard.
5. [worker/layout-engine.ts](../../apps/portal/src/features/identity-graph/worker/layout-engine.ts) with [worker/protocol.ts](../../apps/portal/src/features/identity-graph/worker/protocol.ts) and [hooks/useForceLayout.ts](../../apps/portal/src/features/identity-graph/hooks/useForceLayout.ts) — the worker side and the page side.

Back end and shared code, if time allows:
[handlers.ts](../../packages/mock-server/src/identity-graph/handlers.ts),
[graph-store.ts](../../packages/mock-server/src/identity-graph/graph-store.ts),
[schema.ts](../../packages/domain/src/identity-graph/schema.ts),
[graph-ops.ts](../../packages/domain/src/identity-graph/graph-ops.ts), and the feature's own
[README.md](../../apps/portal/src/features/identity-graph/README.md) (12 interview questions with pocket answers).

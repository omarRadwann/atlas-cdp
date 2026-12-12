# 5. Pipelines (React Flow editor)  (route: /atlas-cdp/pipelines and /atlas-cdp/pipelines/:pipelineId)

> A data pipeline in a customer data platform (CDP) is a small factory for customer data. It has three kinds of parts. **Sources** bring data in (website events, a mobile app, a CRM file, a streaming topic). **Transforms** change it (filter rows, rename columns, join two inputs, remove duplicates, match people into one profile, count over a time window). **Destinations** send it out (a segment store, an email tool, an ad audience, a webhook, a warehouse table). On this page you draw that factory as boxes and wires on a canvas. The app checks the wiring while you draw, saves your draft by itself, and "Run" plays a fake run whose progress arrives live over a WebSocket.

## Try it now

Sign in as **Admin** (or Analyst; both can edit). Then:

1. Open **Pipelines** in the left nav. You see three cards (seed data): "Website to UAE segment", "App and CRM to email", "Orders stream (needs work)". Each card shows node count, connection count, version and date. Notice the page is light: React Flow is not loaded yet.
2. Click **Website to UAE segment**. The URL becomes `/pipelines/pip_seed1`. You see the toolbar, the palette on the left, the canvas, and a side panel with tabs Selection / Problems / Run. Four boxes are wired left to right: Website events -> Only UAE visitors -> Match people -> UAE shoppers.
3. Look at the small dots on each box. Left dots are inputs, right dots are outputs. Hover a dot: the tooltip says what type it accepts or gives (events, records, profiles).
4. Click the **Run** tab, then press **Run** in the toolbar. Watch each box get a spinner, then a tick with "rows in / rows out". The table in the Run tab fills in the same numbers. Open DevTools > Network > WS to see the messages (see "Requests" below).
5. Click the **Filter** box ("Only UAE visitors"). The Selection tab becomes a generated form (field, operator, value). Type in the value field: the toolbar badge changes to "Unsaved changes", then to "Saved" about 1.5 seconds after you stop typing.
6. In the palette press **Add Filter** (it is a button; you can also drag it onto the canvas). A new unconnected box appears. The toolbar now says "Fix the errors before running. Errors: 2." and **Run** is disabled. Open the **Problems** tab: it lists the missing input and the dead end, with a button to jump to the node.
7. Select two boxes: the panel offers align left, align top and spread out. Then open **Tidy up** and pick "dagre (fewer crossings)" or "Simple columns". The view re-fits with a 10 % margin. Press **Ctrl+Z** once: every box goes back.
8. Drag one box a long way, then press **Ctrl+Z** once. The whole drag is undone in one step (the Undo button label said "Undo: move" after the drag).
9. Select a box with an output and use the **Connect to another node** form (the keyboard path). Pick a wrong target, for example CRM file -> Aggregate window. A red banner says "Connection refused: This input accepts events, not records."
10. Open the toolbar **More actions** menu (three dots) and pick "Simulate a teammate's edit". Then change anything (add a node). After about 1.5 s the dialog "Someone else saved this pipeline" appears. This is the 409 conflict flow. Choose "Load the newer version" or "Keep my changes".
11. Sign out and sign in as **Marketer** (read-only canvas) and **Viewer** (no access). See "Roles".

## What is on the screen

Top to bottom, left to right. The editor screen is `EditorBody` in [PipelineEditor.tsx](../../apps/portal/src/features/pipelines/components/PipelineEditor.tsx).

**List page** ([PipelineListRoute.tsx](../../apps/portal/src/features/pipelines/routes/PipelineListRoute.tsx)):
- Title and "New pipeline" button (or a "Read only" badge when you lack `pipelines:write`). The button opens `NewPipelineDialog` (name, template: Starter template or Empty canvas).
- Cards grid, one `Card` per pipeline. A skeleton shows while loading, `ErrorState` with retry on error, `EmptyState` when the list is empty.
- `?segment=<name>` in the URL opens the dialog already filled in. `newPipelineForSegmentPath` in [index.ts](../../apps/portal/src/features/pipelines/index.ts) builds that link for other features.

**Editor page** ([PipelineEditorRoute.tsx](../../apps/portal/src/features/pipelines/routes/PipelineEditorRoute.tsx) -> `PipelineEditor`):
- Toolbar - `EditorToolbar.tsx` (`role="toolbar"`): back link, pipeline name input, Undo / Redo, Copy / Paste / Delete, "Tidy up" menu (layout strategies), Export JSON, Import JSON, save status badge, Save, Run, "More actions" menu (teammate edit demo).
- Palette (left, 13 rem) - `NodePalette.tsx`: 15 buttons grouped Sources / Transforms / Destinations, built from `NODE_KIND_SPECS`. Each is a real `<button>` that can also be dragged.
- Canvas (middle) - `PipelineCanvas.tsx`: `<ReactFlow>` with a dotted `Background`, `MiniMap` and `Controls`. Custom node `nodes/PipelineNode.tsx`, custom edge `edges/PipelineEdge.tsx`, custom drag line `ConnectionLine.tsx`. A red `role="alert"` banner appears on top of the canvas when a connection is refused.
- Side panel (right, 20 rem), three tabs:
  - Selection - `ConfigPanel.tsx`: nothing selected = help and shortcut list; one node = name field, generated settings form (`SchemaForm.tsx`), connection list, `KeyboardConnect.tsx`, delete button; many nodes = align buttons and delete.
  - Problems - `ValidationPanel.tsx`: errors and warnings from `validatePipeline`, each with a "show on canvas" button (`useFocusNode`).
  - Run - `RunPanel.tsx`: status badge, rows delivered, table of rows in and out per node.
- `ConflictDialog.tsx`: a modal that cannot be closed with Escape (`mustChoose`).

## Requests to the back end

All URLs start with `/atlas-cdp/api`. The mock is MSW (Mock Service Worker) running in the browser. Every route goes through `apiRoute` in `packages/mock-server/src/middleware/api-route.ts`: random latency (150-600 ms by default), optional failure, then the permission check. Handlers: [handlers.ts](../../packages/mock-server/src/pipelines/handlers.ts). Request functions and keys: [api.ts](../../apps/portal/src/features/pipelines/api.ts).

| When (user action) | Method + URL | Permission | Sends | Returns (shape, 1 line) | Query key / cache |
| --- | --- | --- | --- | --- | --- |
| Open the list page | `GET /pipelines` | `pipelines:read` | nothing | array of summaries `{id, name, version, updatedAt, nodeCount, edgeCount}`, newest first | `['pipelines','list']`, app default staleTime 30 s |
| Create in the dialog | `POST /pipelines` | `pipelines:write` | `{name, template: 'blank' or 'starter', segmentName?}` | 201 + full pipeline `{id, version:1, updatedAt, name, nodes, edges}` | response goes to `['pipelines','detail',id]` with `setQueryData`; then `['pipelines','list']` is invalidated |
| Open the editor | `GET /pipelines/:id` | `pipelines:read` | nothing | the pipeline (nodes: `id, kind, label, position, config`; edges: `id, source, sourcePort, target, targetPort`) or 404 | `['pipelines','detail',id]`, `staleTime: Infinity`, no refetch on window focus |
| Editor opens, and after any WebSocket snapshot | `GET /pipelines/:id/run` | `pipelines:read` | nothing | latest `RunState` or `null` (I saw `null` before any run) | `['pipelines','detail',id,'run']`, `staleTime: 0` |
| Edit, wait 1.5 s, or press Save | `PUT /pipelines/:id` | `pipelines:write` | `{name, nodes, edges, baseVersion}` | 200 + pipeline with `version` + 1, or 409 `{code:'version_conflict', message}` | on success `setQueryData(detail)` and invalidate `['pipelines','list']` |
| Conflict dialog, either choice | `GET /pipelines/:id` | `pipelines:read` | nothing | the server copy | not cached (`fetchPipeline` calls `http.get` directly) |
| Run button | `PUT` first if the draft is dirty, then `POST /pipelines/:id/run` | `pipelines:write` | nothing | 202 `{runId, pipelineId, topic: 'pipeline-run:<id>'}` | plain `useMutation`, no cache |
| More actions > teammate edit | `POST /pipelines/:id/simulate-edit` | `pipelines:write` | nothing | pipeline with version + 1 and name ending " (edited by Layla)" | none |

What I saw in the browser (Admin, seed `pip_seed1`): `GET /pipelines`, `GET /pipelines/pip_seed1`, `GET /pipelines/pip_seed1/run` -> `null`, then `PUT /pipelines/pip_seed1` -> 200 with `version: 2`, then `POST .../run` -> 202. On the dev server the first two GETs showed up twice each. I did not check why (React StrictMode is the likely cause).

Things to know about these calls:
- **Autosave** ([useAutosave.ts](../../apps/portal/src/features/pipelines/hooks/useAutosave.ts)): a `setTimeout` of `AUTOSAVE_DELAY_MS = 1500` is restarted on every `revision` change. Only one save runs at a time. `baseVersion` is the version the draft started from. On a 409 with code `version_conflict` the store's `conflict` is set, autosave stops and the dialog opens. The browser also prints "409 (Conflict)" in the console; that is the network log, not an app error.
- **Invalid drafts can be saved.** On PUT the server only checks the shape of the body (zod `SavePipelineBodySchema`). Graph rules (`validatePipeline`) are checked on Run only. I saw a PUT with an unconnected Filter return 200.
- **Run** ([usePipelineRun.ts](../../apps/portal/src/features/pipelines/hooks/usePipelineRun.ts)): `start()` calls `saveNow()` first, because the server runs the SAVED version. If the save fails, a toast says "The pipeline could not be saved, so it cannot run yet." Server answers for `/run`: 403 `flag_off` (feature flag `pipeline-run` is off), 404, 422 `invalid_pipeline` (it re-runs `validatePipeline`), 409 `run_in_progress`.
- **Failure injection**: `?fail=network` or `?fail=<status>` on any API URL, or the error rate in the Developer panel, make calls fail. The shared query client does not retry 4xx errors and retries 5xx errors up to twice (`shouldRetry` in `app/query-client.ts`).
- **Cancelling**: the three `queryFn`s pass `{ signal }` to `http.get`, so leaving the page aborts them. An aborted error is not shown as a failure (`kind === 'aborted'` checks in both routes).
- Responses are parsed with zod schemas inside `HttpClient` (`PipelineSchema`, `PipelineSummaryListSchema`, `RunStartedSchema`, `LatestRunSchema`). A wrong shape becomes a validation error, not bad data in the UI.

### WebSocket

One socket to `ws://localhost:5173/atlas-cdp/ws/events` (MSW `ws.link('*/ws/events')`, [realtime/handlers.ts](../../packages/mock-server/src/realtime/handlers.ts)). The topic for a run is `pipeline-run:<pipelineId>`. The editor subscribes as soon as it opens (before any Run click) with `useRealtimeTopic` inside `usePipelineRun`. I captured these frames by wrapping `window.WebSocket` in the page, because MSW replaces the real socket and Playwright's `page.on('websocket')` does not see it:

```
in   {"type":"welcome","connectionId":"..."}
out  {"type":"subscribe","topics":["pipeline-run:pip_seed1"]}
out  {"type":"snapshot","topic":"pipeline-run:pip_seed1"}
in   {"type":"snapshot","topic":"pipeline-run:pip_seed1","seq":0,"data":null}
--- press Run ---
in   {"type":"event","topic":"pipeline-run:pip_seed1","seq":1,"sentAt":...,"payload":{"type":"run-started","runId":"run_fT6HMWg6","order":["n_web","n_filter","n_identity","n_segment"]}}
in   seq 2   payload {"type":"node-started","runId":"...","nodeId":"n_web"}
in   seq 3   payload {"type":"node-finished","runId":"...","nodeId":"n_web","rowsIn":0,"rowsOut":21616,"durationMs":652}
in   seq 4-5 n_filter    rowsIn 21616 -> rowsOut 7590
in   seq 6-7 n_identity  rowsIn 7590  -> rowsOut 957
in   seq 8-9 n_segment   rowsIn 957   -> rowsOut 957
in   seq 10  payload {"type":"run-finished","runId":"...","rowsDelivered":957}
```

In the dev build I saw the subscribe / snapshot / unsubscribe / subscribe / snapshot sequence twice (effects run twice in development). The message format (`welcome`, `event`, `snapshot`, `seq`) is described in the header of [simulator.ts](../../packages/mock-server/src/realtime/simulator.ts): `publish(topic, payload)` numbers each message per topic and per connection. The Developer panel setting "Dropped live events" makes some `seq` numbers vanish, so the client sees a gap and asks for a snapshot. `usePipelineRun` answers every snapshot callback by calling `GET /run` (the mock has no snapshot data for this topic and returns `null` in the snapshot).

The run itself is a timer script in [runner.ts](../../packages/mock-server/src/pipelines/runner.ts): wait 300 ms, `run-started`, then for each node in topological order `node-started`, wait 250-700 ms, `node-finished`; then `run-finished`. Row counts come from `simulateRun` in the domain package, seeded with `hashString("<pipelineId>:<version>")`, so the same pipeline at the same version gives the same numbers (21,616 / 7,590 / 957 for the seed at version 1). After a save the version changes, so the numbers change.

## Component tree

```
PipelineListRoute.tsx  (route /pipelines)
  NewPipelineDialog                        (only with pipelines:write)
  Card per pipeline -> Link to /pipelines/:id

PipelineEditorRoute.tsx  (route /pipelines/:pipelineId)
  Skeleton | ErrorState (404 "does not exist") | editor
  EditorStoreProvider  key={pipeline.id}  readOnly={!canWrite}     (creates the Zustand store)
    PipelineEditor.tsx
      ReactFlowProvider
        LiveAnnouncer                       (aria-live messages)
          EditorBody                        (composes hooks: useAutosave, usePipelineRun,
            |                                useImportExport, useEditorShortcuts, useValidationResult)
            ValidationContext
              EditorToolbar.tsx
              NodePalette.tsx               (not rendered for read-only)
              PipelineCanvas.tsx
                ReactFlow  nodeTypes={pipeline: PipelineNode}  edgeTypes={pipeline: PipelineEdge}
                  nodes/PipelineNode.tsx    (typed Handles, run status, error mark)
                  edges/PipelineEdge.tsx    (bezier path, delete button, dashes while running)
                  ConnectionLine.tsx        (line while dragging; red when refused)
                  Background, MiniMap, Controls
              aside Tabs
                ConfigPanel.tsx -> SingleNode -> SchemaForm.tsx, KeyboardConnect.tsx
                ValidationPanel.tsx
                RunPanel.tsx
              ConflictDialog.tsx
```

Pure logic with no React lives in `packages/domain/src/pipelines/`: [node-kind.ts](../../packages/domain/src/pipelines/node-kind.ts) (ports), [catalogue.ts](../../packages/domain/src/pipelines/catalogue.ts) (15 kinds), [validate.ts](../../packages/domain/src/pipelines/validate.ts), [pipeline.ts](../../packages/domain/src/pipelines/pipeline.ts) (schemas and `reduceRunEvent`), `simulate.ts`, `serialize.ts`, `layout.ts`, `templates.ts`.

## Where the state lives

| State | Lives in (URL / TanStack Query / Redux / Zustand / local useState / ref) | Why there |
| --- | --- | --- |
| Which pipeline is open | URL param `:pipelineId` | Deep links and the back button work |
| `?segment=` prefill | URL search param | Other features can link here |
| Pipeline list | TanStack Query `['pipelines','list']` | Server data; refreshed by invalidation after create or save |
| Saved pipeline (first load) | TanStack Query `['pipelines','detail',id]`, `staleTime: Infinity` | It only seeds the editor; a refetch must not overwrite unsaved work |
| The draft: `nodes`, `edges`, `name` | Zustand store from `createEditorStore` ([store.ts](../../apps/portal/src/features/pipelines/store.ts)), one per open pipeline, given through React context | Changes up to 60 times a second while dragging; many components must read small slices |
| Undo/redo stack | `createHistory` (domain) in the store's closure, not in state; only flags (`canUndo`, `undoLabel`) are in state | The stack itself is never rendered |
| `revision`, `savedRevision`, `version`, `conflict` | Zustand store | Autosave and the save badge read them |
| Selection | Inside the React Flow node objects (`selected`) in the store | Controlled flow: the store is the only copy |
| Clipboard | Zustand store (`clipboard`) | Copy and paste inside the editor |
| Last refused connection (`lastRejection`) | Zustand store | The canvas banner and the Connect form share it |
| Latest run (`run`) | Zustand store, filled by WebSocket events and by `GET /run` | Nodes and the Run tab are two views of one slice |
| Validation result | Derived in `useValidationResult` and shared by `ValidationContext` ([useValidation.ts](../../apps/portal/src/features/pipelines/hooks/useValidation.ts)) | Never stored; computed with `useMemo` from the graph structure |
| Settings form values | react-hook-form inside `SchemaForm`; valid values are committed to the store | Typing should not re-render the whole editor |
| Create dialog (open, name, template) | local `useState` | One small form |
| Conflict dialog busy/error | local `useState` in `ConflictDialog` | Only that dialog uses it |
| Toasts, feature flags, session and permissions | Redux (app level) | Shared by the whole app; `useFlag('pipeline-run')` and `useHasPermission` read them |
| Live connection | `RealtimeClient` (an external store) read through `useRealtimeTopic` | Not React state |

## How it works, step by step

### A. Open the editor
1. Click a card. React Router lazy-loads `PipelineEditorRoute.tsx` (a separate chunk that includes React Flow and dagre).
2. `useQuery(pipelineDetailQuery(http, pipelineId))` sends `GET /api/pipelines/:id`. The handler is in `mock-server/src/pipelines/handlers.ts`; data comes from `store.ts` (a `Map` saved to `localStorage` key `atlas.mock-pipelines`).
3. The route renders `<EditorStoreProvider key={pipeline.id} pipeline readOnly={!canWrite}>`. The provider calls `createEditorStore`, which converts the domain pipeline into React Flow nodes (`toEditorGraph` in `model/flow-types.ts`).
4. `PipelineCanvas` reads `nodes` and `edges` from the store and passes them to `<ReactFlow>`. `fitView` runs once with `padding: '10%'` (`model/fit-view.ts`).
5. `usePipelineRun` subscribes to `pipeline-run:<id>` and calls `GET /run` once to show the last run.

### B. Edit, undo, autosave (controlled flow)
1. You drag a node. React Flow calls `onNodesChange` with a `NodeChangeset` (new in React Flow 13). The store's `onNodesChange` does this:
   - `remove` changes are ignored (deletes go through `onDelete`, so one Delete key press is one undo step);
   - position changes with `dragging: true` are applied at once with `new NodeChangeset(ephemeral).applyTo(state.nodes)`, and the start position is remembered in a `Map`;
   - when the change with `dragging: false` arrives, ONE command `moveNodesCommand('history.move', from, to)` goes through `run()`.
2. `run()` calls `history.execute(graph, command)` and adds 1 to `revision`. Nothing is saved yet.
3. `useAutosave` has an effect that depends on `revision`. It restarts a 1500 ms timer. When the timer fires, `saveNow()` reads fresh state with `store.getState()`, converts nodes back to the domain shape (`toPipelineGraph`; positions are rounded) and calls `PUT /pipelines/:id` with `baseVersion: state.version`.
4. The mock's `updatePipeline` (`mock-server/src/pipelines/store.ts`) is a compare-and-set. If `current.version !== body.baseVersion` it returns a conflict. Otherwise it saves and returns `version + 1`.
5. Success: `markSaved(version, revisionAtSave)`. If you kept editing during the request, `revision` is already higher, so the badge stays "Unsaved changes" and the timer saves again.
6. Conflict (409): `setConflict`, the dialog opens. "Load the newer version" -> `GET /pipelines/:id` -> `loadServerVersion` (replaces the draft and clears history). "Keep my changes" -> `GET` only to learn the server version -> `rebase(serverVersion)` -> `saveNow()` (overwrites on purpose).

### C. Draw a connection
1. You drag from an output dot to an input dot. While you hover, React Flow calls `isValidConnection` (a store action). It calls `checkConnection(toGraphLike(nodes, edges), attempt)` from the domain package. `ConnectionLine.tsx` turns red when the answer is no.
2. `checkConnection` checks, in this order: same node, unknown node, unknown port, port type mismatch, duplicate edge, input already used (when the port is not `multiple`), and cycle (`wouldCreateCycle`: a new edge A -> B makes a loop if A is already reachable from B).
3. If valid, `onConnect` -> `connect()` -> `addElementsCommand('history.connect', [], [edge])`. One undo step.
4. If invalid, React Flow does not call `onConnect`. `onConnectEnd` in `PipelineCanvas` sees `state.isValid === false` and calls `explainConnection`, which stores the reason in `lastRejection`. The banner shows `connection.refused` with a translated reason, and the live region announces it.
5. Port types are `events`, `records` and `profiles`. A Filter or Deduplicate output has type `{ inheritFrom: 'in' }`, so it gives whatever type came in; `resolvePortTypes` follows that chain. A handle `id` is the port id (`in`, `out`, `left`, `right`), so an edge stores `sourcePort` and `targetPort`.

### D. Run
1. Click Run. `start()` -> `saveNow()` (does nothing if nothing changed) -> `POST /pipelines/:id/run`.
2. The handler checks the flag, loads the saved pipeline, runs `isRunnable(validatePipeline(pipeline))` (422 if not), refuses if a run is already going (409), calls `startRun(pipeline)` and answers 202 at once.
3. `runner.ts` plans the run with `simulateRun`, then uses timers to call `emit()`. `emit` folds the event into its own latest-run copy with `reduceRunEvent` and calls `publish('pipeline-run:<id>', event)`.
4. In the page, `useRealtimeTopic` receives `{type:'event', payload}`. `RunEventSchema.safeParse(payload)` makes it typed (a bad payload is dropped). `applyRunEvent` does `run: reduceRunEvent(state.run, event)`.
5. Each `PipelineNode` reads only `s.run?.nodes[id]`, so only the node whose status changed re-renders. `PipelineEdge` checks whether its source node has started and animates dashes. `RunPanel` renders the same `run` object as a table. The Run button shows a spinner while `run.status === 'running'` and is disabled.

## Patterns and best practices here

- **Controlled React Flow** -> `PipelineCanvas.tsx` + `store.ts` -> one source of truth for undo, autosave, validation and panels. React Flow 13 style: `changes.applyTo(nodes)` on a `NodeChangeset` (and `EdgeChangeset`) instead of `applyNodeChanges`.
- **`nodeTypes` and `edgeTypes` at module scope** -> top of `PipelineCanvas.tsx` -> a new object each render would remount every node.
- **One generic custom node** -> `PipelineNode.tsx`, wrapped in `memo`, reads the kind spec; there is no `switch (kind)` anywhere. Handles carry port ids and `aria-label`s that name the type.
- **Fine-grained store subscriptions** -> `useEditorStore(selector)`, `useShallow`, `selectSelectedIds` (returns a string), `createStructureSelector` in `model/structure.ts` (same graph object while only positions change, so validation does not rerun during a drag), and a per-node run selector. The actions object never changes identity.
- **Store per editor, through context** -> `createEditorStore` + `EditorStoreContext` (Zustand vanilla store, not a global singleton). `key={pipeline.id}` gives a fresh store per pipeline.
- **Command pattern with coalescing** -> `model/commands.ts` and `packages/domain/src/history/history.ts`. Every edit is `{label, apply, revert, coalesceKey?}`. Commands with the same `coalesceKey` within 500 ms merge (arrow-key bursts, typing in one field). A drag records one move at drop.
- **Rules as pure functions in the domain package** -> `checkConnection` and `validatePipeline` (cycles by topological sort, required inputs, zod config, dead ends, duplicate paths as a warning). The same code runs in the canvas, in the mock server's `/run` and in tests. They return a `Result` or an issue list with a reason code, not exceptions.
- **Data-driven node kinds** -> `defineNodeKind` (an identity function that keeps literal types, with a `const` type parameter) + `NODE_KIND_SPECS` as const. The `NodeKind` union is computed from the data.
- **Schema-generated form** -> `model/schema-fields.ts`: `z.toJSONSchema(schema, { io: 'input' })`, read by a small zod union into field descriptors (text, url, number, integer, boolean, choice, string-list), cached in a `WeakMap`. `SchemaForm.tsx` uses react-hook-form + `zodResolver`; only values that pass the schema are committed to the store.
- **Strategy + Adapter** -> `layout/dagre-strategy.ts` wraps dagre behind the domain `LayoutStrategy` interface; `LAYOUT_STRATEGIES` feeds the "Tidy up" menu. A pitfall noted in the code: dagre returns node centres, React Flow wants the top-left corner.
- **Optimistic concurrency** -> `baseVersion` + 409 `version_conflict` -> dialog with mine or theirs. No silent merge.
- **Debounced autosave, one save at a time** -> `useAutosave.ts`; it reads `store.getState()` inside async code to avoid stale closures.
- **Subscribe first, then start the job, then resync after a gap** -> `usePipelineRun.ts`; 202 Accepted for long work.
- **Parse unknown input** -> WebSocket payloads (`RunEventSchema.safeParse`), imported files (`parsePipelineFile` returns `Result<PipelineGraph, ImportProblem[]>`), and the mock's localStorage data.
- **One reducer on both sides** -> `reduceRunEvent` in `pipeline.ts` is a pure `switch` over a discriminated union on `type`, used by the mock runner and by the client store.
- **Fit view padding is `'10%'`** -> `model/fit-view.ts`. In React Flow 12.5+ and 13 a bare number is pixels, so `0.2` meant 0 px.
- **A keyboard and screen-reader path for every pointer action** -> palette buttons, `KeyboardConnect`, arrow keys to move nodes, Delete, shortcuts in `useEditorShortcuts` (Ctrl/Cmd+Z, Y, Shift+Z, C, V, A; only while focus is inside the editor and not in a text field), `ariaLabelConfig` for React Flow's own texts, `LiveAnnouncer`. After a delete, focus returns to the canvas wrapper so Ctrl+Z still works.
- **Container vs view** -> `EditorBody` owns the side-effect hooks; toolbar, panels and canvas get props and read the store.
- **Lazy routes** -> `index.ts` manifest with two `lazy` imports; the list page does not import React Flow.
- **Query key factory + `queryOptions`** -> `pipelineKeys` in `api.ts` (hierarchy: `['pipelines']` > list / detail > run).
- **The canvas stays left-to-right in Arabic** -> node text follows `dir`, the diagram does not mirror (decision table in the feature README).

## Roles: what changes

Permissions come from `packages/domain/src/auth/permissions.ts`. The feature manifest requires `pipelines:read`.

| Role | What they see or can do here |
| --- | --- |
| Admin | `pipelines:read` and `pipelines:write`. New pipeline, edit, autosave, Run, import, teammate-edit demo. Can also switch the `pipeline-run` flag in the Developer panel. Checked in the browser. |
| Analyst | Same as Admin on this page (`pipelines:read` + `pipelines:write`). Checked: list, editor, PUT 200, Run 202 and the live events all work. |
| Marketer | Has `pipelines:read` only. The list shows a "Read only" badge instead of "New pipeline". The editor opens in read-only mode: the toolbar has only Back, the name (disabled), a "Read only" badge and Export; no palette (the column is empty), no Undo/Redo, Save, Run or More menu; nodes cannot be dragged or connected and the Delete key is off. Checked in the browser. Direct calls: `GET` works; `POST /pipelines` and `POST /pipelines/pip_seed1/run` return 403 `{"code":"forbidden","message":"Your role needs the \"pipelines:write\" permission."}`. |
| Viewer | No `pipelines:read`. The "Pipelines" link is not in the nav. Typing `/atlas-cdp/pipelines` shows the "No access" page: `Your role (Viewer) does not have the permission "pipelines:read".` Direct `GET /pipelines`, `GET /pipelines/:id` and the write calls all return 403. |

The run flag is also checked on the server (403 `flag_off`), and when it is off the Run button is disabled with a screen-reader hint "Runs are switched off by a feature flag." I did not toggle the flag in the browser.

## Things to test like a pro

- **Slow network**: open the Developer panel (the settings icon in the header, or the command palette entry "Open the developer panel"). Raise "Minimum latency (ms)" and "Maximum latency (ms)". The list shows skeleton cards, the editor shows a skeleton toolbar and canvas, and the save badge stays on "Saving..." longer. Press Run while a save is in flight: `start()` awaits `saveNow()` before it posts.
- **Errors**: set "Error rate (%)" to 100, or add `?fail=500` to a request. Expect `ErrorState` with a retry button on the list, a "Save failed" badge when autosave fails, and a toast "The run could not start." on a failed Run. I did not try these in the browser.
- **Dropped live events**: set "Dropped live events (%)" above 0 and press Run. A lost message leaves a gap in `seq`; the client asks for a snapshot and `usePipelineRun` calls `GET /run` to repair the node states. Also try "Drop the live connection" in the middle of a run. Not tried by me.
- **Conflict**: More actions > "Simulate a teammate's edit", then edit. Check that the dialog cannot be closed with Escape. I tried "Load the newer version": the badge went back to "Saved" and the draft was replaced by the server copy. I did not click "Keep my changes".
- **Validation**: open "Orders stream (needs work)". The Problems tab shows 3 errors (Big spenders needs a connection on its input; data from Orders topic and from Hourly totals never reaches a destination), and Run is disabled with a reason. Connect Hourly totals to Big spenders and the errors go away.
- **Bad connections**: wrong type (CRM file to Aggregate window gives "This input accepts events, not records."), input already used, duplicate, same node, loop. Because of the check order, an occupied input is reported before a loop (I tried to make a loop on the seed pipeline and got "This input already has a connection.").
- **Undo detail**: drag then Ctrl+Z once (one step, I checked). Arrow keys on a selected node: quick presses merge into one step. Typing in one settings field merges within 500 ms. Add a node, then Undo.
- **Copy and paste**: select a node, Ctrl+C, Ctrl+V. The copy is offset by 32 px and selected. Edges are copied only when both ends are in the selection. The undo label becomes "Undo: paste" (I saw this).
- **Import and export**: Export downloads `<slug>.pipeline.json` (I got `walkthrough-test-edited-by-layla.pipeline.json`). Import a file that is not JSON or has a wrong port: a toast "Import failed" lists reasons. A good import is undoable.
- **Keyboard only**: Tab to a palette button and press Enter ("Add Filter"); Tab to a canvas node, Enter to select, arrows to move, Delete to remove, Ctrl+Z to undo. Use the Connect form instead of dragging a wire.
- **Reload on a deep link**: reload on `/pipelines/pip_seed1`. The saved draft comes back because the mock saves to `localStorage` (`atlas.mock-pipelines`). Edits younger than 1.5 s are lost.
- **Unknown id**: `/pipelines/nope` should show "This pipeline does not exist." with a back button (404, no retry button).
- **Arabic + RTL, dark mode**: switch language from the command palette. Panels and node text flip; the canvas keeps its left-to-right flow. Not checked by me.
- **Back button**: from the editor, Back (or the browser back button) returns to the list.

## Say it in the interview

1. "A pipeline in a CDP is a graph: sources bring data in, transforms clean and join it, destinations send it to tools like email or ads. I built a visual editor where each wire is typed, so you cannot connect events to something that only takes profiles."
2. "I used React Flow in controlled mode. Nodes and edges live in a Zustand store, React Flow sends changes, and I decide which ones to apply. In version 13 the changes arrive as a changeset that applies itself with `applyTo`. That gives me one source of truth for undo, autosave and validation."
3. "A drag fires about 60 position events a second. I apply every frame but record only one undo command when the drag ends. Quick arrow-key presses merge with a coalesce key. Deletes go through `onDelete`, so nodes and edges are one step."
4. "`isValidConnection` must return a boolean, so I call a pure domain function, `checkConnection`, that returns a reason. React Flow uses the yes or no. On a refused drop I run the same check again and show the reason. The server runs the same rules before a run, because the client can be bypassed."
5. "Autosave is a debounced effect on a revision counter. Every save sends `baseVersion`. If someone saved first, the server answers 409 and the user chooses mine or theirs. We never merge silently."
6. "Run answers 202 with a topic name. The client subscribes before it starts the run, and events arrive on `pipeline-run:<id>`. A pure reducer, shared by the mock server and the client, folds each event into a run state. If messages are lost, the sequence-number gap triggers a resync from `GET /run`."
7. "The settings form is generated from the zod schema of each node kind with `z.toJSONSchema`. Adding a setting is one line in the catalogue; the form and the validation follow."

## Open these files first

1. [store.ts](../../apps/portal/src/features/pipelines/store.ts): the controlled-flow store, `onNodesChange`, history, copy/paste, layout, conflict and run state. Read the header comment first.
2. [PipelineCanvas.tsx](../../apps/portal/src/features/pipelines/components/PipelineCanvas.tsx): where React Flow meets the store (module-scope `nodeTypes`, `isValidConnection`, `onConnectEnd`, drop).
3. [validate.ts](../../packages/domain/src/pipelines/validate.ts) with [node-kind.ts](../../packages/domain/src/pipelines/node-kind.ts): `checkConnection`, `validatePipeline`, typed ports and `inheritFrom`.
4. [useAutosave.ts](../../apps/portal/src/features/pipelines/hooks/useAutosave.ts) with [ConflictDialog.tsx](../../apps/portal/src/features/pipelines/components/ConflictDialog.tsx) and the mock [store.ts](../../packages/mock-server/src/pipelines/store.ts): `baseVersion`, 409, mine or theirs.
5. [usePipelineRun.ts](../../apps/portal/src/features/pipelines/hooks/usePipelineRun.ts) with [runner.ts](../../packages/mock-server/src/pipelines/runner.ts) and `reduceRunEvent` in [pipeline.ts](../../packages/domain/src/pipelines/pipeline.ts): the live run.

Also: the feature [README.md](../../apps/portal/src/features/pipelines/README.md) has a decision table and 12 interview questions with short "pocket" answers.

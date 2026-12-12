# Identity graph explorer

## 1. What it does

Shows how one person's emails, phones, devices, cookies and loyalty cards link to other people.
You can expand nodes, search, move between nodes with the keyboard, and merge or split profiles (with confirmation and undo).
A second page draws a 5,000-node sample on a canvas, with the force layout running in a Web Worker.

## 2. Data flow

```mermaid
flowchart LR
  URL["URL: depth, layout, renderer, node"] --> Route[NeighbourhoodRoute]
  Route -->|TanStack Query| API["GET /api/identity/:customerId"]
  API --> Store["useExplorerStore (Zustand): working copy + history"]
  Store -->|IdentityGraph| Model[fromIdentityGraph]
  Model --> Layout["LayoutStrategy: force / radial / dagre"]
  Layout --> Renderer{"GraphRenderer"}
  Renderer --> Flow["React Flow (DOM)"]
  Renderer --> Canvas["Canvas + quadtree"]
  Flow & Canvas -->|onSelect / onExpand| Route
  Route -->|merge / split| Mut["POST /api/identity/merge, /split"]
  Mut -->|response patch| Cmd["Command (patch + server effect)"] --> Store
  Store -->|undo / redo effect| Mut
  Sample[SampleRoute] -->|"GET /api/identity/sample"| Worker["force-layout.worker (d3-force)"]
  Worker -->|"Float32Array positions (transferred)"| Canvas
```

## 3. Key decisions

| Decision                                                                                    | Why                                                                                                                                   | Alternative we did not choose                                                   |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| The graph is bipartite: person to identifier only                                           | Merge and split become simple edge moves; "shared device" is just an identifier with two people                                       | Person-to-person edges with a "via" label: harder to merge and to explain       |
| One `GraphRendererProps` contract for both renderers                                        | The page does not know how the graph is drawn; React Flow and canvas are swapped by a URL value                                       | Two pages with copied logic                                                     |
| Layouts behind `LayoutStrategy` (force, radial, dagre), output is a `Float32Array`          | Every renderer reads the same positions; the worker can transfer the same shape                                                       | Each renderer computes its own layout                                           |
| React Flow for small graphs (cap 2,000 nodes), canvas for large ones (10,000)               | DOM nodes are accessible and easy to style; canvas draws thousands of nodes at one draw call per batch                                | WebGL (fastest, but much more code and no text layout)                          |
| Force layout for the sample in a Web Worker, with a main-thread fallback                    | 5,000 nodes of physics would block clicks and scrolling on the main thread                                                            | `requestIdleCallback` slices on the main thread (still competes with rendering) |
| Positions sent as transferable `Float32Array`s, tagged with a `runId`                       | No copy per message; old runs' late messages are ignored                                                                              | Plain arrays of `{x, y}` (structured clone of every object)                     |
| Merge and split are pessimistic; undo and redo are optimistic with rollback                 | A merge changes data others depend on, so we wait for the server; undo is expected to be instant                                      | Optimistic merge: the screen could show a merge the server refused              |
| A command stores the patch AND the server call for each direction                           | Undo knows exactly which request makes it real (merge is undone by a split that re-creates the same person id)                        | Refetch the whole neighbourhood after every step (slow, loses expanded nodes)   |
| Selection, depth, layout and renderer in the URL                                            | Shareable links and the back button work; tests can open a node directly                                                              | Component state                                                                 |
| Roving tabindex + spatial arrow keys in React Flow; one `role="application"` for the canvas | Tab enters the graph once; arrows move to the node in that direction, which matches what the eye sees                                 | One tab stop per node (hundreds of Tab presses)                                 |
| The graph area is always `dir="ltr"`; the dagre and radial layouts mirror themselves in RTL | A drawing is a picture; flipping the CSS would mirror the minimap and controls, not the meaning                                       | Mirror the whole canvas with CSS                                                |
| Own search combobox instead of `@atlas/ui` `Combobox`                                       | The ui Combobox is a select (button + popover over all options); we need an always-visible input with ranked matches over 5,000 nodes | Reuse the ui Combobox and accept a slower, unranked list                        |

## 4. File map

| File                                          | Read it for                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `index.ts`                                    | The manifest: nested lazy routes                                          |
| `api.ts`                                      | Query keys, query options, merge/split calls, `IdentityEffect`            |
| `commands.ts`                                 | Merge and split as undoable commands (patch + server effect)              |
| `store.ts`                                    | Zustand working copy, history, undo/redo/rollback                         |
| `hooks/useIdentityActions.ts`                 | Mutations, toasts, expand with a node cap, rollback on failure            |
| `hooks/useLayoutPositions.ts`                 | Running a layout strategy and keeping old positions when the graph grows  |
| `hooks/useForceLayout.ts`                     | Talking to the worker: run ids, status, reheat, stop                      |
| `hooks/useThemeColors.ts`                     | `useSyncExternalStore` to read CSS colours for the canvas                 |
| `hooks/useFocusNode.ts`                       | A focus request that waits until the node has a position and is measured  |
| `shared/perf/useFps.ts` (shared)              | FPS with `requestAnimationFrame`; says "paused" while the tab is hidden   |
| `model/render-graph.ts`                       | The index-based shape every renderer and layout reads                     |
| `model/keyboard-nav.ts`                       | Choosing the next node in an arrow direction                              |
| `model/search.ts`                             | Ranked node search                                                        |
| `model/node-style.ts`                         | Colour, shape and icon per node type; weak link threshold                 |
| `layout/*`                                    | The three `LayoutStrategy` implementations and their registry             |
| `worker/protocol.ts`                          | Typed messages to and from the worker, with guards                        |
| `worker/layout-engine.ts`                     | The worker's logic, testable without a worker                             |
| `worker/force-layout.worker.ts`               | The two-line worker entry                                                 |
| `worker/layout-client.ts`                     | Creating the worker, or the main-thread fallback                          |
| `renderers/types.ts`, `renderers/registry.ts` | The `GraphRenderer` contract and lazy renderers                           |
| `renderers/flow/*`                            | React Flow: custom nodes, confidence edges, minimap, keyboard focus       |
| `renderers/canvas/camera.ts`                  | Pan and zoom maths                                                        |
| `renderers/canvas/hit-test.ts`                | Quadtree hit testing                                                      |
| `renderers/canvas/draw.ts`                    | Viewport culling, level of detail, batched drawing                        |
| `renderers/canvas/CanvasRenderer.tsx`         | Pointer, wheel and keyboard handling; redraw only when needed             |
| `components/*`                                | Search, details panel, merge and split dialogs, legend, perf panel        |
| `routes/*`                                    | The layout with tabs, the picker, the neighbourhood page, the sample page |
| `packages/domain/src/identity-graph/`         | Schemas, BFS, patches, merge and split helpers                            |
| `packages/mock-server/src/identity-graph/`    | The deterministic mock graph and its endpoints                            |

## 5. Interview questions

**1. When do you draw a graph with the DOM, and when with canvas?**
DOM nodes (React Flow, SVG) are real elements: they get focus, screen reader names, CSS and click
events for free. But every node costs layout and memory, so a few thousand nodes make panning slow.
Canvas is one element: you draw pixels yourself, so 10,000 nodes are cheap, but you must rebuild
hit testing, focus, labels and accessibility by hand. This feature uses React Flow up to 2,000 nodes
and canvas for the large sample, behind one renderer interface so the page can switch.
_Pocket:_ "DOM for rich, accessible, small graphs; canvas for big ones, and I rebuild hit testing and a11y."

**2. Why run the force layout in a Web Worker?**
A force layout runs hundreds of ticks, and each tick touches every node and link. On the main
thread that blocks input and rendering, so the page feels frozen. In a worker, the physics runs on
another thread and the page only receives positions to draw. We send positions as a `Float32Array`
and transfer its buffer, so there is no copy. If workers fail, the same engine runs on the main thread.
_Pocket:_ "Heavy loops off the main thread; send typed arrays and transfer them."

**3. How does the worker protocol avoid stale results?**
Every `start` message carries a new `runId`. The worker tags every positions message with it, and
the page ignores messages whose run id is not the current one. A `stop` or `reheat` for an old run
is ignored by the worker too, so a late message cannot kill the new layout. Messages are checked
with type guards on both sides, because `postMessage` data is `unknown` at runtime.
_Pocket:_ "Tag every run with an id and drop anything from an old run."

**4. How does click hit testing work on a canvas?**
The canvas does not know what was drawn where. We put node positions in a quadtree (d3-quadtree),
convert the mouse position from screen to world coordinates with the camera, and ask the quadtree
for the nearest node within a radius. That is roughly O(log n) instead of checking every node.
The quadtree is rebuilt only when positions change, not on every mouse move.
_Pocket:_ "Screen to world, then a quadtree nearest-point search within a radius."

**5. What is viewport culling and level of detail?**
Culling means we draw only nodes inside the visible world rectangle (plus a small margin), and links
with at least one visible end. Level of detail means we draw less when zoomed out: dots instead of
shapes, and no labels below a zoom level, with a cap of 150 labels. The selected and hovered nodes
always get a label. Both rules live in a pure `planFrame` function, so they are unit tested.
_Pocket:_ "Draw only what is visible, and less detail when it is small."

**6. How do you make a graph keyboard accessible?**
Tab should enter the graph once, not visit every node, so React Flow nodes use a roving tabindex:
only the selected node has `tabIndex=0`. Arrow keys move to the closest node in that direction
(a cone search on positions), Enter expands, Escape clears. The canvas is one `role="application"`
element with help text and a live region that announces the selected node. Every pointer action
(zoom, fit, expand, select) also has a button or key.
_Pocket:_ "Roving tabindex, spatial arrow keys, and a live region for the canvas."

**7. How do merge and split support undo?**
The server answers a merge with a patch: nodes and edges added and removed. A patch can be inverted,
so undo applies the inverse locally. Each command also stores the server call for each direction: a
merge is undone by a split that re-creates the same person id, and a split is undone by a merge.
Undo is optimistic: the screen changes at once, and if the server call fails we roll back and say so.
_Pocket:_ "Invertible patches for the screen, and a stored server call for each direction."

**8. Why is the merge itself pessimistic when undo is optimistic?**
Merging two profiles changes data that segments and pipelines depend on, and the server may refuse
it (permissions, a person already merged). Showing a merge that did not happen would be misleading.
Undo, on the other hand, reverses a change the server already accepted, so it almost always works,
and users expect undo to be instant. We still roll back when it fails.
_Pocket:_ "Wait for the server on risky changes; be instant on safe, expected ones."

**9. Why put the layouts behind a strategy interface?**
Force, radial and layered layouts have very different code, but the renderers only need positions.
Each strategy takes the same input (node count, links, root, direction) and returns a `Float32Array`.
The page picks one by id from the URL, and a test loops over all of them. Adding a new layout means
adding one file and one registry line.
_Pocket:_ "Same input, same output, swappable by id: the Strategy pattern."

**10. How do you handle RTL in a graph?**
The graph is a picture in world coordinates, so we do not mirror it with CSS; that would also flip
React Flow's minimap and controls. Instead the graph area is `dir="ltr"`, and the layouts that have a
reading direction (layered and radial) mirror themselves when the page is RTL. Everything around the
graph (toolbar, details, dialogs) follows the page direction with logical CSS properties.
_Pocket:_ "Keep the drawing LTR and let the layouts mirror their meaning."

**11. Why is BFS limited by depth and node count?**
Identity graphs have hubs: a shared tablet or a family card can connect many people, and each of
them has more identifiers. Without limits, depth 4 can pull in a large part of the graph. BFS gives
us the nearest nodes first, so cutting at a node cap keeps the most relevant part. The response says
`truncated`, and the page tells the user to lower the depth or expand node by node.
_Pocket:_ "BFS gives nearest first, so a depth and node cap keeps what matters and we say we cut."

**12. Why does the canvas keep camera and hover in refs, not state?**
Pan, zoom and hover change many times per second. If they were React state, every mouse move would
re-render the component tree. In refs, a mouse move only schedules one `requestAnimationFrame` draw.
React state is used only for things the rest of the page must see, like the selected node.
_Pocket:_ "Per-frame values in refs with one rAF redraw; React state only for what the page needs."

## 6. Try it

1. **Add a layout.** Write `layout/grid.ts` that places nodes in a square grid, add it to
   `layout/registry.ts` and `LAYOUT_IDS`, and add the `layout.grid` label to both locale files.
   The layout tests in `__tests__/model.test.ts` will check it automatically.
2. **Feel the worker.** In `worker/layout-client.ts`, force the main-thread fallback. Open the large
   sample at 5,000 nodes with "Show performance" on, and compare the FPS while the layout runs.
3. **Tune level of detail.** In `renderers/canvas/draw.ts`, change `LABEL_ZOOM` and `MAX_LABELS`,
   then add a `planFrame` test in `__tests__/canvas.test.ts` that proves your new rule.

# Pipelines (React Flow canvas)

## 1. What it does

A visual editor for data pipelines: drag sources, transforms and destinations onto a canvas and
wire their typed ports. Wrong links are refused with a reason, every change can be undone, the
draft autosaves with conflict handling, and a simulated run lights up each node with row counts.

## 2. Data flow

```mermaid
flowchart LR
  subgraph Browser
    RF[React Flow canvas] -- "changes (NodeChangeset)" --> Store[(Zustand editor store)]
    Panel[Config panel / Connect form / toolbar] -- actions --> Store
    Store -- "nodes, edges (controlled)" --> RF
    Store -- "every undoable change" --> History[createHistory: undo/redo stack]
    Store -- "structure only" --> Validate[validatePipeline in domain]
    Validate --> Problems[Problems panel + node error marks]
    Store -- "revision changed, 1.5 s later" --> Autosave[useAutosave]
  end
  Autosave -- "PUT /api/pipelines/:id + baseVersion" --> Mock[Mock server]
  Mock -- "409 version_conflict" --> Conflict[Conflict dialog]
  Run[Run button] -- "save, then POST /:id/run" --> Mock
  Mock -- "WS topic pipeline-run:&lt;id&gt;" --> RunState[reduceRunEvent] --> Store
```

## 3. Key decisions

| Decision                                                                                      | Why                                                                                                              | Alternative we did not choose                                                                                       |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Controlled React Flow: nodes and edges live in a Zustand store, React Flow only draws them    | One source of truth for undo, autosave, validation and the side panel                                            | Uncontrolled `defaultNodes` + reading `getNodes()`: less code, but undo and saving must then reach into the library |
| One undo step per user intent: a whole drag, a whole delete, a burst of arrow keys            | Users think in actions, not in the 60 position events a drag fires                                               | Recording every change event: undo would move a node back one pixel at a time                                       |
| Remove changes from React Flow are ignored; deletion goes through `onDelete`                  | React Flow sends edge removes and node removes separately; `onDelete` gives both at once, so it becomes one step | Applying remove changes: two undo steps for one Delete key press                                                    |
| Connection rules live in `@atlas/domain` (`checkConnection`, `validatePipeline`)              | The same rules run in the canvas, in the side panel, in the server's run check and in unit tests                 | Rules inside the React component: cannot be reused or tested without a DOM                                          |
| Port types with `inheritFrom` (a filter outputs what it receives)                             | A filter after web events outputs events; after a CRM file it outputs records                                    | A fixed output type per kind: forces many duplicate kinds                                                           |
| Config forms generated from each kind's zod schema (`z.toJSONSchema` -> field list)           | Adding a setting to a kind is one line in the catalogue; the form, defaults and validation follow                | One hand-written form per kind: 15 forms to keep in step                                                            |
| Layout behind a `LayoutStrategy` interface (dagre and a simple layered one)                   | The editor does not know which algorithm runs; swapping in ELK later touches one file                            | Calling dagre directly from the toolbar                                                                             |
| Autosave with `baseVersion` and a 409 conflict dialog                                         | Two tabs or two people cannot silently overwrite each other                                                      | Last write wins: simple, but loses work                                                                             |
| Keyboard path for every pointer action (palette buttons, Connect form, arrow keys, shortcuts) | Dragging between 12 px dots is impossible for keyboard and many screen-reader users                              | Canvas-only editing                                                                                                 |
| The canvas stays left-to-right in Arabic; the panels and node text follow the language        | A data flow diagram reads source -> destination; React Flow positions are absolute                               | Mirroring all x positions in RTL: confusing when two people share a pipeline                                        |

## 4. File map

| File                                                                             | Read it for                                                                                    |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `packages/domain/src/pipelines/node-kind.ts`                                     | Port types, `defineNodeKind`, typed input and output ports                                     |
| `packages/domain/src/pipelines/catalogue.ts`                                     | The 15 node kinds with zod config schemas and row estimators                                   |
| `packages/domain/src/pipelines/pipeline.ts`                                      | `Pipeline` schemas, save body with `baseVersion`, run events and `reduceRunEvent`              |
| `packages/domain/src/pipelines/validate.ts`                                      | `checkConnection` (one link) and `validatePipeline` (the whole graph)                          |
| `packages/domain/src/pipelines/simulate.ts`                                      | `simulateRun`: topological order and seeded row counts                                         |
| `packages/domain/src/pipelines/layout.ts`                                        | The `LayoutStrategy` interface and a simple layered layout                                     |
| `packages/domain/src/pipelines/serialize.ts`                                     | Export/import file format and its checks                                                       |
| `packages/mock-server/src/pipelines/*`                                           | Versioned store (409), run timer that publishes to the WebSocket topic                         |
| `store.ts`                                                                       | **Start here.** The controlled-flow store: change handling, history, copy/paste, align, layout |
| `model/commands.ts`                                                              | Undoable commands (add, remove, move, update, rename, replace)                                 |
| `model/flow-types.ts`                                                            | Domain node <-> React Flow node mapping                                                        |
| `model/structure.ts`                                                             | A selector that ignores position-only changes (performance)                                    |
| `model/schema-fields.ts`                                                         | zod schema -> list of form fields                                                              |
| `model/connection.ts`, `model/issues.ts`                                         | Turning rejection reasons and issues into translated messages                                  |
| `components/PipelineCanvas.tsx`                                                  | `<ReactFlow>` setup: module-scope `nodeTypes`, `isValidConnection`, drop, a11y labels          |
| `components/nodes/PipelineNode.tsx`                                              | A custom node with typed `Handle`s, memoized                                                   |
| `components/edges/PipelineEdge.tsx`                                              | A custom edge with a delete button and a "flowing" animation during a run                      |
| `components/ConnectionLine.tsx`                                                  | The line drawn while dragging, red with the reason when the drop would be refused              |
| `components/SchemaForm.tsx`                                                      | react-hook-form + zodResolver form generated from the schema                                   |
| `components/KeyboardConnect.tsx`                                                 | The keyboard way to connect two nodes                                                          |
| `components/ConfigPanel.tsx`, `ValidationPanel.tsx`, `RunPanel.tsx`              | The side panel tabs                                                                            |
| `components/EditorToolbar.tsx`, `ConflictDialog.tsx`                             | Undo/redo, tidy, import/export, save status, run; conflict choice                              |
| `hooks/useAutosave.ts`                                                           | Debounced save, single flight, 409 handling                                                    |
| `hooks/usePipelineRun.ts`                                                        | Subscribe to the run topic, start a run, resync after a gap                                    |
| `hooks/useValidation.ts`, `hooks/useEditorShortcuts.ts`, `hooks/useFocusNode.ts` | Validation result, keyboard shortcuts, "show this node"                                        |
| `layout/dagre-strategy.ts`                                                       | dagre behind `LayoutStrategy`                                                                  |
| `routes/*`                                                                       | The list page (create dialog) and the editor page (loading, not found, read only)              |
| `__tests__/*`                                                                    | Store + history, schema form, routes; `apps/portal/e2e/pipelines.spec.ts` for real dragging    |

## 5. Interview questions

**1. What is a "controlled" React Flow, and why did you choose it?**
In a controlled flow you own the `nodes` and `edges` arrays and pass them in as props. React Flow
does not change them itself; it calls `onNodesChange` and `onEdgesChange` with a list of changes,
and you decide what to apply. Here the arrays live in a Zustand store, so the canvas, the side
panel, autosave and undo all read the same data. The cost is that you must apply changes quickly,
because a drag fires one change per frame. In React Flow 13 the changes come as a
`NodeChangeset` that applies itself with `changes.applyTo(nodes)`.
_Pocket:_ "I own the arrays; React Flow suggests changes and I decide which ones happen."

**2. Why must `nodeTypes` and `edgeTypes` be defined outside the component?**
React Flow compares the `nodeTypes` object by reference. If you write it inline, a new object is
made on every render, React Flow thinks the types changed, and it remounts every node. That loses
focus, restarts effects and is slow. Defining it at module scope (or with `useMemo`) keeps one
object forever. React Flow even logs a warning when it sees a new object.
_Pocket:_ "A new `nodeTypes` object each render remounts every node; keep it at module scope."

**3. How do you make undo/redo work with a drag that fires sixty events a second?**
Position changes with `dragging: true` are applied to the store but not recorded. The first one
remembers where each node started. When the change with `dragging: false` arrives, we record one
"move" command from the start positions to the end positions. Keyboard moves have no drag start,
so they use a `coalesceKey`; presses within 500 ms merge into one step. Selection changes are
never recorded, because they are not edits.
_Pocket:_ "Apply every drag frame, record only the drop, merge quick arrow presses."

**4. How does `isValidConnection` work, and how do you tell the user why a link is refused?**
React Flow calls `isValidConnection` while the user drags over a handle, and refuses the drop if it
returns false. Ours calls the domain's `checkConnection`, which checks the node exists, the port
types match, the input is free, the link is not a duplicate, and it would not create a loop. A
boolean cannot carry a reason, so `onConnectEnd` runs the same check once more when a drop was
refused and stores the reason, which a banner shows and a screen reader announces. The custom
connection line also turns red with the reason while dragging.
_Pocket:_ "The domain says yes or no with a reason; React Flow uses the yes/no, the UI shows the reason."

**5. How do you detect that a new edge would create a cycle?**
A new edge from A to B makes a loop exactly when A can already be reached from B. So we walk the
graph from B along existing edges (a depth-first search) and see if we reach A. That is linear in
the size of the graph and runs on every hover, which is fine for pipelines of dozens of nodes. The
full validator uses a topological sort (Kahn's algorithm): if it cannot place every node, the rest
are in a cycle.
_Pocket:_ "Adding A->B loops if B already reaches A; one DFS answers it."

**6. What are the common React Flow performance pitfalls, and what did you do about them?**
Every drag frame creates a new `nodes` array, so anything that reads all nodes re-renders 60 times
a second. We memoize the custom node and edge components so only the moved node re-renders. Each
node reads its own run status with a narrow selector, not the whole run state. Validation uses a
"structure selector" that returns the same graph object while only positions or selection change,
so the validator does not rerun during a drag. And `nodeTypes`, the snap grid and other props are
module constants, so React Flow sees stable props.
_Pocket:_ "Memo nodes, narrow selectors, stable props, and skip work when only positions change."

**7. How do custom handles carry port types?**
Each `Handle` gets an `id` equal to the port id from the catalogue (`in`, `out`, `left`, `right`).
React Flow puts that id into the connection as `sourceHandle` and `targetHandle`. The validator
looks up the port spec by kind and id to find what the input accepts and what the output produces.
Output types can inherit from an input, so a filter after web events outputs events. The handle's
colour and `aria-label` also come from the type, so the user can see it.
_Pocket:_ "Handle id = port id; the catalogue knows the port's type."

**8. How does autosave avoid overwriting someone else's changes?**
Every save sends `baseVersion`, the server version this draft started from. The server compares it
with the current version; if they differ, it answers 409 instead of saving. The editor then shows
a dialog: keep mine (save again on top of the new version) or take theirs (load the server copy).
Saves are debounced by 1.5 s after the last edit and only one runs at a time. A `revision` counter
tells us whether new edits arrived while a save was in flight.
_Pocket:_ "Optimistic locking: send the version you edited, get 409 if someone saved first."

**9. How is the config form generated from a zod schema?**
Each node kind has a zod object with defaults. `z.toJSONSchema` turns it into JSON Schema, and a
small parser maps each property to a field type: text, URL, number with a range, switch, choice or
list. The form uses react-hook-form with `zodResolver(schema)`, so validation is the same schema the
server and importer use. Valid values are committed to the store as the user types; invalid ones
show a translated error and are not committed.
_Pocket:_ "One schema drives the defaults, the form fields and the validation."

**10. How do live run updates reach the canvas, and what if events are missed?**
The run button saves first, because the server runs the saved version, then POSTs `/run`. The
server publishes events (`node-started`, `node-finished`, `run-finished`) on the WebSocket topic
`pipeline-run:<id>`. A pure reducer (`reduceRunEvent`) folds each event into a run state in the
store; nodes read their status from it. We subscribe before starting, and after a reconnect we
fetch the latest run state with GET, so a gap in events cannot leave a node stuck on "running".
_Pocket:_ "Subscribe first, start second, and resync from the server after any gap."

**11. How can a keyboard or screen-reader user build a pipeline?**
Every palette item is a button that adds the node in the middle of the view. React Flow nodes are
focusable: Enter selects, arrow keys move, Delete removes, and we translate its built-in
announcements with `ariaLabelConfig`. The side panel has a Connect form with selects for the target
node and input, which uses the same `connect` action and shows the same refusal reasons. Undo,
redo, copy and paste work with the usual shortcuts while focus is inside the editor.
_Pocket:_ "Every drag has a button or form twin that calls the same store action."

**12. Why put validation and simulation in a domain package instead of the component?**
The rules are plain functions over plain data, so they run anywhere: in the canvas, in the mock
server before a run, in the importer and in fast unit tests. The component only maps results to
text and colours. If we later add a server in another language, the rules are already isolated and
documented. It also keeps React Flow types out of the domain, so the library can change without
touching the rules.
_Pocket:_ "Rules are pure functions over data; the UI only shows their results."

## 6. Try it

1. **Add a node kind.** Add a "Score" transform (`records` in, `profiles` out, one `model` choice
   setting) to `packages/domain/src/pipelines/catalogue.ts`, an icon in
   `registry/presentation.ts`, and texts in both locale files. The palette, the form and the
   validator pick it up with no other change.
2. **Add a layout strategy.** Write a `gridLayout` that places nodes in rows of four and add it to
   `LAYOUT_STRATEGIES` in `layout/dagre-strategy.ts`. Check that "Tidy up" lists it and that one
   undo puts every node back.
3. **Make a rule stricter.** Make `validatePipeline` report a warning when a filter's `value` is
   empty. Add a test in `packages/domain/src/pipelines/pipelines.test.ts`, then see the warning in
   the Problems tab and use its button to focus the node.

# Segments (segment builder)

## 1. What it does

Build an audience from nested AND/OR rule groups (with NOT, up to 4 levels), using a field
picker, an operator chosen by field type and a matching value editor. You see a live,
debounced audience estimate, a plain-language summary, the JSON and an illustrative SQL query.
Edits can be undone and are autosaved, with a 409 "someone else saved" dialog. A 4-step wizard
creates new segments. The list page duplicates and deletes them optimistically.

## 2. Data flow

```mermaid
flowchart LR
  subgraph Domain["@atlas/domain/segments"]
    Types["types.ts: SegmentNode union<br/>OperatorValueMap"] --> Tree["tree.ts: edits by path"]
    Types --> Validate["validate.ts: validateSegment"]
    Types --> Eval["evaluate.ts: evaluateSegment"]
    Types --> Text["text.ts / query.ts"]
    Schema["schema.ts: zod"] --> Validate
  end
  subgraph Portal["features/segments"]
    Store["store.ts: zustand + undo history"] --> Builder["SegmentBuilder<br/>RuleGroupEditor (recursive)<br/>RuleConditionRow"]
    Registry["field-registry.ts"] --> Builder
    Builder -->|actions| Store
    Store --> Estimate["useAudienceEstimate<br/>(debounce 400 ms, abort)"]
    Store --> Autosave["useAutosave<br/>(1.5 s, version)"]
  end
  subgraph Mock["mock-server/segments"]
    Handlers["handlers.ts"] --> MStore["store.ts (versioned)"]
    Handlers --> MEst["estimate.ts (sample scan)"]
  end
  Tree --> Store
  Validate --> Builder
  Text --> Builder
  Estimate -->|POST /estimate| Handlers
  Autosave -->|PUT + version, 409| Handlers
  Eval --> MEst
```

## 3. Key decisions

| Decision                                                                                                                        | Why                                                                                                              | Alternative we did not choose                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Conditions are a discriminated union on `fieldType`; operators and values come from one `OperatorValueMap` through mapped types | A wrong operator/value pair does not compile; adding an operator is one line in the map                          | One loose `Condition { operator: string; value: unknown }`: simple, but every bug is found at run time |
| Every node has a stable `id`; edits use **paths** (`[1, 0]`)                                                                    | Ids give React stable keys and focus targets; paths make pure edits easy with structural sharing                 | Ids only (needs a lookup per edit) or paths only (keys change on every move)                           |
| One zustand **vanilla store per editor**, passed by context                                                                     | Rows subscribe to the slice they need; the store is created per page, so tests and two editors never share state | Global store: simpler, but leaks state between segments; `useReducer`: re-renders the whole tree       |
| Undo with **snapshot commands** on the shared `createHistory`, typing coalesced by node id for 1 s                              | Structural sharing makes snapshots cheap; one Ctrl+Z undoes a typed number, not each key                         | Inverse operations per action: less memory, much more code and bugs                                    |
| Field-type **registry** maps a type to its operators and value editor                                                           | The row does not know about types; a new field type is one registry entry                                        | A `switch` inside the row: fine for two types, painful for six                                         |
| Drag with **pointer events** and `elementFromPoint`, plus ArrowUp/Down on the handle                                            | No dependency, works with mouse, pen and touch; the keyboard path walks into and out of groups                   | A drag-and-drop library: more features, more weight, and the lesson is hidden                          |
| Estimate runs only on a **valid** tree, debounced 400 ms, with `keepPreviousData` and an abort signal                           | No requests for half-typed rules; the old number stays (dimmed) while the new one loads                          | Estimate on every change: floods a slow endpoint and flickers                                          |
| Server estimate scans a **2,000-customer sample** and scales up                                                                 | Keeps the mock fast in the browser; the UI says "estimated from N scanned"                                       | Full scan of 100,000 customers: exact but slow in a service worker                                     |
| Optimistic concurrency: PUT sends `version`; stale gives **409**; user picks keep mine / take theirs                            | Nobody overwrites a teammate silently                                                                            | Last write wins (silent data loss) or locking (blocks people)                                          |
| Wizard steps are a **reducer state machine**; form values live in react-hook-form + zod                                         | Illegal moves (skip ahead, double submit) are impossible; each step validates only its fields                    | Booleans like `isSubmitting` + `step` numbers: easy to reach impossible states                         |

## 4. File map

Domain (`packages/domain/src/segments/`)

| File                  | Role                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------- |
| `types.ts`            | The AST types: `SegmentGroup`, `SegmentCondition`, `OperatorValueMap`, `ValueFor<T, O>` |
| `fields.ts`           | The field catalog (`SEGMENT_FIELDS`), field types, operators, `findField`               |
| `tree.ts`             | Pure edits by path: insert, remove, duplicate, move, `moveNodeBy`, depth limits         |
| `schema.ts`           | zod schemas for the AST, segments, estimate request/response, field list                |
| `validate.ts`         | `validateSegment` (meaning checks) and `parseSegment` (zod shape + meaning)             |
| `evaluate.ts`         | `evaluateSegment(node, customer, { now, getEvents })`                                   |
| `text.ts`, `query.ts` | `segmentToText` (en/ar) and `segmentToQuery` (parameterised SQL)                        |
| `visitor.ts`          | `foldSegment`: one recursive walk, many uses                                            |
| `*.test.ts`           | Unit and type-level tests                                                               |

Mock (`packages/mock-server/src/segments/`): `handlers.ts` (endpoints, 409, 422, slow estimate),
`store.ts` (seed + versioned CRUD + teammate simulator), `estimate.ts`, `segments.test.ts`.

Portal (`apps/portal/src/features/segments/`)

| File                | Role                                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`          | Manifest: `/segments`, `/segments/new` (permission + flag guards), `/segments/:segmentId`                                                                                                   |
| `api.ts`            | Query keys, query options and write functions                                                                                                                                               |
| `store.ts`          | Builder store: tree, details, version, undo/redo, dirty check                                                                                                                               |
| `field-registry.ts` | Field type -> operators + value editor                                                                                                                                                      |
| `wizard-machine.ts` | The wizard's step reducer                                                                                                                                                                   |
| `hooks/`            | `useBuilder`, `useAudienceEstimate`, `useAutosave`, `usePointerDrag`, `useIssues`, `useAnnouncer`, `useFieldCatalog`, `useDebouncedValue`                                                   |
| `components/`       | `SegmentBuilder`, `RuleGroupEditor`, `RuleConditionRow`, `DragHandle`, `value-editors`, `EnumMultiSelect`, `AudienceEstimate`, `SegmentSummaryPanel`, `LiveAnnouncer`, `dialogs`, `wizard/` |
| `routes/`           | `SegmentListRoute`, `SegmentEditorRoute`, `SegmentWizardRoute`                                                                                                                              |
| `locales/`          | English and Arabic strings (same keys)                                                                                                                                                      |
| `__tests__/`        | Store, wizard machine, editor (keyboard, 409, read-only, axe), list and wizard                                                                                                              |

E2E: `apps/portal/e2e/segments.spec.ts`.

## 5. Interview questions

**1. How do you make an invalid operator/value pair a compile error?**
Put the rules in one type map: field type -> operator -> value type (`OperatorValueMap`). A
mapped type turns each operator entry into an `{ operator, value }` object, and indexing the
result with `[keyof ...]` gives a union of only the legal pairs. The condition type is then a
union over field types, discriminated by `fieldType`. Code that writes `{ fieldType: 'number',
operator: 'contains' }` fails to compile, and a `switch` on `fieldType` narrows the value. The
type tests in `types.test.ts` lock this in with `@ts-expect-error`.
_Pocket:_ "One type map, mapped into a union of legal pairs, discriminated by field type."

**2. Why do the client and the server both validate the tree?**
Client validation is for the user: it shows the problem next to the rule and stops pointless
requests. The server cannot trust the client, so it parses the body with zod (shape) and runs
`validateSegment` (meaning) again, returning 422 with a code. Sharing the same domain function
means both sides agree on what "valid" means. The co-pilot stage will also produce trees, and
`parseSegment` is the gate it must pass.
_Pocket:_ "Client validation is UX; server validation is security; one shared function keeps them in sync."

**3. How does the recursive editor avoid re-rendering the whole tree on each keystroke?**
Edits are immutable with structural sharing, so an edit replaces only the nodes on the path to
the change; every other node keeps its object identity. `RuleGroupEditor` and `RuleConditionRow`
are wrapped in `memo`, and their props are the node itself plus strings (path key, issue codes),
so unchanged subtrees skip rendering. Actions come from a stable object in the store, so passing
them does not break memo. Issues are passed as a joined string for the same reason.
_Pocket:_ "Structural sharing + memo + stable props: only the changed path re-renders."

**4. How does undo work, and why does typing not create 30 undo steps?**
Each edit is a command with `apply` and `revert` that hold snapshots of the old and new root;
structural sharing makes these cheap. The history pushes commands on an undo stack and clears
redo on a new edit. Value edits carry a coalesce key (`value:<nodeId>`): a second edit with the
same key within 1 second merges into the previous command. Leaving the input calls
`breakCoalescing`, so the next edit starts a new step.
_Pocket:_ "Snapshot commands, merged by a key inside a time window."

**5. How do you give drag and drop a keyboard alternative?**
Every row has a handle button. With a pointer you drag it; with the keyboard you focus it and
press ArrowUp or ArrowDown. The domain's `moveNodeBy` walks the tree in reading order, so moving
up from just below a group goes into that group's end, and moving up from a group's first child
leaves the group. After each move we announce "Moved X to position N in group level L" in a
polite live region and refocus the handle, because moving remounts it. Escape cancels a pointer drag.
_Pocket:_ "A handle button: pointer drags it, arrow keys walk it through the tree, a live region says where it went."

**6. What happens to focus when the focused element disappears?**
If you remove a rule, its buttons unmount and focus falls to `<body>`, so a keyboard user loses
their place. We move focus on purpose: removing a rule focuses the group's "Add rule" button,
adding a rule focuses its field picker, and after undo/redo we focus the Rules heading if focus
was lost. Without the undo fix, the second Ctrl+Z did nothing because the keydown never reached
the builder; a test caught that.
_Pocket:_ "Never let focus fall to body: decide where it goes after every removal."

**7. How does the live estimate stay responsive against a slow endpoint?**
The tree is debounced by 400 ms, and the query runs only when the tree is valid. TanStack Query
passes an `AbortSignal`, so when the key changes the old request is cancelled (the mock answers
499 for aborted requests). `placeholderData: keepPreviousData` keeps the last number on screen,
dimmed, while the new one loads. The `aria-live` region announces only settled numbers, so a
screen reader is not flooded.
_Pocket:_ "Debounce, abort the old request, keep the old number dimmed, announce only final values."

**8. Explain the 409 flow. Why not just retry?**
Each segment has a `version`. A PUT sends the version the edits are based on; if the server has a
newer one, it returns 409 and saves nothing. Retrying blindly would overwrite the teammate's work,
which is exactly what versioning prevents. So we stop autosave and ask: "Keep mine" fetches the
latest version and saves our copy over it; "Take theirs" loads the server copy and clears history.
Autosave also does not retry the same failed data in a loop.
_Pocket:_ "Optimistic concurrency: send the base version, a 409 means ask the human."

**9. Why is the wizard a reducer and not a few booleans?**
With `step`, `isSubmitting`, `isDone` and `error` as separate state, you can reach impossible
combinations, like submitting from step 1 or going back while a request runs. A reducer with a
tagged `phase` (`editing | submitting | failed | done`) lists the legal transitions and returns
the same state for illegal events, so double clicks are harmless. It is also a pure function and
easy to test. react-hook-form holds the values; each step validates only its own fields with `trigger`.
_Pocket:_ "Model steps as a state machine so impossible states cannot be represented."

**10. How does an optimistic delete roll back correctly?**
In `onMutate` we cancel in-flight list queries (so a late response cannot overwrite our change),
save every cached list, then remove the row from all of them. On error we put the saved lists
back and show a toast; on success we toast. In both cases `onSettled` invalidates the lists, so
the cache ends up matching the server. Duplicate works the same way with a temporary row.
_Pocket:_ "Cancel, snapshot, patch; restore on error; always refetch when settled."

**11. Where does this design break at scale?**
The estimate is a sample scan, fine for a demo but not exact; a real system would push
`segmentToQuery` to a warehouse and cache counts. Snapshot undo keeps up to 100 roots, fine for
trees of 40 rules. The rule limit (40) and depth limit (4) are product limits that also keep the
recursive UI usable. Field labels live in the domain catalog; a real product would load them
from the server per tenant (the API already has `/segment-fields`).
_Pocket:_ "Sample estimate, bounded trees and a static catalog: fine here, would move server-side at scale."

## 6. Try it

1. **Add an operator.** Add `endsWith: string` to the `string` entry of `OperatorValueMap` in
   `packages/domain/src/segments/types.ts`. Follow the type errors: `OPERATORS`, the phrase
   table in `text.ts`, `query.ts`, `evaluate.ts` and both locale files must all learn it.
2. **Break the focus fix.** In `components/SegmentBuilder.tsx`, remove the `keepFocus()` calls
   and run `pnpm exec vitest run --project portal apps/portal/src/features/segments`. The
   keyboard test fails on the second Ctrl+Z. Read why.
3. **See the 409.** Open a segment, turn autosave off, press "Simulate a teammate's edit",
   change the name and press Save. Try both buttons in the dialog, then open the developer panel,
   set latency to 1500 ms and watch the estimate dim while it reloads.

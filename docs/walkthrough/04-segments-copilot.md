# 4. Segments and the Co-pilot  (routes: /atlas-cdp/segments, /atlas-cdp/segments/new, /atlas-cdp/segments/:segmentId, /atlas-cdp/copilot)

> A **segment** is a saved audience: a set of rules like "city is Dubai AND tier is Gold" that picks customers out of the whole customer base. Marketing tools use segments to decide who gets a campaign. This chapter covers the segment list, the create wizard, the rule builder (the editor page), and the **Co-pilot**, which turns a sentence into rules. The Co-pilot is **not an AI model**. It is a small rule-based parser (word lists plus regular expressions) that runs in the browser and sends nothing to any server.

Everything below was checked in the running app (Vite dev server, MSW mock back end) as admin, marketer, analyst and viewer. Playwright logs every request twice (once from the page, once from the service worker). In the tables there is one row per real call.

## Try it now

1. Sign in as **Marketer**. Open **Segments** in the side nav. You see 3 seeded segments in a table. Notice the **New segment** button and the Duplicate and Delete icons in the last column. Open the Network tab: one `GET /api/segments`.
2. Type `gold` in the search box. The URL becomes `/segments?q=gold` (search lives in the URL) and one `GET /api/segments?q=gold` fires. Clear it again.
3. Hover (do not click) the first segment name. A `GET /api/segments/seg_1` fires. That is the **prefetch on hover**. Now click it: the editor opens with no extra wait for that request.
4. In the editor, look at the right column. An estimate card shows a number like "4,050 customers of 100,000 (estimated from 2,000 scanned)". Network: `POST /api/segments/estimate?segmentId=seg_1`.
5. Press **Add rule**. A new City rule appears with no value. Notice: the status says "Not saved: fix the rules first", the estimate card says it needs valid rules, and no request is sent. Open **Values for City**, tick **Dubai**, close the popup. After about 0.4 s a new estimate request fires. After 1.5 s a `PUT /api/segments/seg_1` fires and the status goes to "All changes saved". The Version badge goes up by one.
6. Press **Undo** (or click inside the builder, not in a text box, and press Ctrl+Z). The rule disappears. Type a long number into a number rule and press Undo once: the whole number goes away in one step (typing is merged).
7. **See a 409.** Click **Simulate a teammate's edit** (dashed box at the bottom). A toast says "A teammate saved version N". Now change the **Name** field. After 1.5 s autosave fires, the server answers 409, and a dialog "Someone else saved this segment" opens. Try **Take theirs** (your name edit is dropped, version jumps) and then repeat with **Keep mine** (your edit wins, version goes up by 2 in total).
8. Open **Co-pilot** (button in the editor header). A side sheet opens. Click the first example sentence, press **Ask**. Watch the JSON stream in and the status line change from "Writing the answer…" to "Answer checked and valid. Review the change below." Open the Network tab: **no request** is made. Press **Replace the rules**, then **Undo** in the builder: the old rules come back. The Undo button tooltip says "Undo: Co-pilot rules".
9. Go back to the list. Press the Duplicate icon: a "Copy of ..." row appears at once (before the server answers). Then delete the copy: the row vanishes at once, a dialog asks first.
10. Switch role (sign out, sign in as Analyst, then Viewer) and repeat steps 1 and 3 (see "Roles" below). Open `/atlas-cdp/segments/new` and `/atlas-cdp/copilot` by typing the URL.

## What is on the screen

**List page** (`/segments`) — `SegmentListRoute.tsx` in features/segments/routes
- Title, "Mock data" note, **New segment** button (shown only if you have `segments:write` and the `segment-wizard` flag is on).
- Search box (value in `?q=`).
- Table: name link + summary sentence + rule count, status badge, size, owner, updated date, actions. A row whose id starts with `seg_tmp_` is the optimistic "Saving…" copy.
- `DeleteDialog` (`components/dialogs.tsx`).

**Create wizard** (`/segments/new`) — `SegmentWizardRoute.tsx`
- Step bar (4 buttons: Details, Rules, Schedule, Review). A later step is disabled until you reached it.
- Step 1 Details: `FormField` + `Input` (name), `Textarea` (description), `StatusRadios` (draft or active).
- Step 2 Rules: the same `SegmentBuilder` as the editor page, with its own new store.
- Step 3 Schedule: `ScheduleField.tsx` (manual, daily, weekly).
- Step 4 Review: `ReviewStep` (summary text, estimate card, `PreviewList.tsx` of up to 500 matching customers, virtualised).
- Back and Next buttons. The Next button becomes **Create segment** on the last step.

**Editor page** (`/segments/:segmentId`) — `SegmentEditorRoute.tsx`
- Header: back link ("All segments"), name as h1, Version badge, save status text (`data-testid="save-status"`), Autosave switch, **Feed from a pipeline** link, **Co-pilot** button, **Save** button.
- Details bar: Name, Description, Status.
- `SegmentBuilder.tsx`: toolbar (Undo, Redo, issue count), the recursive rule tree (`RuleGroupEditor.tsx` and `RuleConditionRow.tsx`), and an aside with `AudienceEstimate.tsx` and `SegmentSummaryPanel.tsx` (plain-words summary, JSON, SQL, paste-JSON box).
- Dashed demo box: **Simulate a teammate's edit**.
- `ConflictDialog` and `UnsavedChangesDialog` (`components/dialogs.tsx`).
- `CopilotSheet` (defined in the same route file) holding the lazy `CopilotPanel`.

**Co-pilot page** (`/copilot`) — `CopilotPage.tsx` in features/copilot/pages
- Title, intro text, then `CopilotPanel.tsx`: sentence box, three example buttons, "Answer quality" select, Ask or Stop button, a status line, "What the parser understood" notes, the streamed JSON box, the diff (`DiffView.tsx`), Accept and Reject buttons.

## Requests to the back end

All handlers are in [handlers.ts](../../packages/mock-server/src/segments/handlers.ts) and go through `apiRoute` (latency, failure injection, permission check, in [api-route.ts](../../packages/mock-server/src/middleware/api-route.ts)). The query keys come from `segmentKeys` in [api.ts](../../apps/portal/src/features/segments/api.ts).

| When (user action) | Method + URL | Permission | Sends | Returns (shape) | Query key / cache |
|---|---|---|---|---|---|
| Open list, type in search | `GET /api/segments?q=` | `segments:read` | `q` (omitted when empty) | `{ items: SegmentSummary[] }` (no rule tree; has `summary {en, ar}`, `conditionCount`, `size`, `version`) | `['segments','list',{q}]`, staleTime 30 s (app default), `keepPreviousData` |
| Hover or focus a name; open editor; Duplicate; keep mine; take theirs | `GET /api/segments/:id` | `segments:read` | nothing | `Segment` (full tree, `version`) | `['segments','detail',id]`, 30 s. Keep mine and take theirs use `staleTime: 0` to force a fresh read |
| Open a builder | `GET /api/segment-fields` | `segments:read` | nothing | `{ fields: SegmentFieldDef[] }` (key, type, category, label en/ar, options) | `['segments','fields']`, `staleTime: Infinity`. While loading, the built-in `SEGMENT_FIELDS` is used |
| Rules change (valid tree), 400 ms after the last change | `POST /api/segments/estimate?segmentId=` | `segments:read` | `{ root, sampleLimit }` (20 in the editor, 500 in the wizard review). `segmentId` only in the editor of a writer | `{ count, total, scanned, matchedInScan, sample[] }` | `['segments','estimate',{root,sampleLimit,segmentId}]`, staleTime 60 s, `keepPreviousData`, abort signal |
| Autosave (1.5 s) or Save | `PUT /api/segments/:id` | `segments:write` | `{ name, description, status, schedule, root, version }` | the saved `Segment` (version + 1) | no key; on success `setQueryData(detail)` and invalidate `['segments','list']` |
| Wizard Create; Duplicate; Co-pilot page Accept | `POST /api/segments` | `segments:write` | `SegmentDraft` (no version) | `201` + `Segment` (version 1) | invalidate lists (wizard, duplicate) or `['segments']` (co-pilot page) |
| Confirm delete | `DELETE /api/segments/:id` | `segments:write` | nothing | `204` | invalidate lists |
| "Simulate a teammate's edit" | `POST /api/segments/:id/simulate-edit` | `segments:write` | `{}` | `Segment` with root flipped AND/OR and version + 1 | none |

**Observed responses (real):**
- Estimate: `{"count":4050,"total":100000,"scanned":2000,"matchedInScan":81,"sample":[...]}`. The server scans every 50th customer (2,000 of 100,000) and scales up ([estimate.ts](../../packages/mock-server/src/segments/estimate.ts)). Sample rows have only id, name, city, tier, lifetimeValue (no email or phone).
- 409: `{"code":"version_conflict","message":"Someone saved version 5 after your version 4."}` and nothing is saved.
- 422 (I sent an empty group by hand): `{"code":"segment_emptyGroup","message":"This group has no rules."}`. An enum rule with no values gives `segment_emptyValue` ("Choose at least one value."). The code is `segment_` + the domain issue code.
- 400 for a body with the wrong shape, e.g. `{"code":"bad_request","message":"Invalid input: expected string, received undefined"}`.
- 403 for a viewer sending PUT or POST: `{"code":"forbidden","message":"Your role needs the \"segments:write\" permission."}`.

**Things worth knowing**
- **Cancel.** Every query function passes `signal`, so TanStack Query aborts a request nobody waits for. The estimate handler checks `request.signal.aborted` after its delay and answers 499.
- **Slow on purpose.** The estimate waits an extra 500 to 1,200 ms, but only when the Dev panel's maximum latency is above 0 (default latency is 150 to 600 ms).
- **Retries.** `shouldRetry` in [query-client.ts](../../apps/portal/src/app/query-client.ts): no retry for 4xx, aborted or validation errors; up to 2 retries for 5xx and network errors. Mutations never retry.
- **Optimistic list updates.** Delete and Duplicate follow: cancel list queries, snapshot all cached lists, patch them, roll back with an error toast on failure, then invalidate on settle.
- **Server side validation.** The estimate, POST and PUT handlers parse the body with zod and then run `validateSegment`. So a 422 can only reach you if the client sent an invalid tree.
- **No 422 from the estimate any more.** It used to happen: in the wizard, Add rule (City, no value) then tick Dubai gave
  `POST /api/segments/estimate` 422 `segment_emptyValue` (logged in the console), then a good 200. Cause: `useAudienceEstimate`
  checked validity on the CURRENT tree but put the tree debounced by 400 ms in the query key. For up to 400 ms after the fix
  the query was enabled with the old, invalid tree. Fix: the hook now takes an `isValid(tree)` function and checks the same
  debounced tree it sends. Now the same steps give one 200 and no console error.
  Test: "never sends an estimate request for an invalid (debounced) tree" in `segment-list-wizard.test.tsx` (it listens to every estimate answer and expects only 200s).
- **Side effect.** The estimate is a POST used as a read. With `?segmentId=` it also stores the count as that segment's `size` (that is what the list shows). Analysts and viewers do not send `segmentId`.
- **No WebSocket** is used by this feature. (The shell's live connection badge is separate.)
- **Co-pilot network.** The Co-pilot's own work makes **no request**. I asked, got a streamed answer, a diff and a refused answer on `/copilot` as admin and marketer, and the only `/api/` calls were after pressing Accept (see below). The sheet's panel code is a lazy chunk (a JS file, not an API call) fetched the first time you open the sheet. I did not measure that chunk in a production build.
- **Co-pilot accept on `/copilot`** makes `POST /api/segments` (status `draft`, manual schedule, name "Co-pilot: <sentence>") then `GET /api/segments/seg_N` and `GET /api/segment-fields` when the editor opens.

## Component tree

```
Segments list: SegmentListRoute.tsx (Component)
  Button > Link /segments/new          (writers + flag)
  Input (search, ?q=)
  table (plain table, not the virtual DataTable)
    Link (prefetch on hover/focus), Badge, IconButton Duplicate, IconButton Delete
  DeleteDialog                          components/dialogs.tsx

Create wizard: SegmentWizardRoute.tsx
  step nav (4 buttons)
  form
    step 1: FormField, Input, Textarea, StatusRadios
    step 2: BuilderContext > SegmentBuilder       (own store)
    step 3: ScheduleField                         components/wizard/ScheduleField.tsx
    step 4: ReviewStep > PreviewList + AudienceEstimate
  UnsavedChangesDialog

Editor: SegmentEditorRoute.tsx
  Component (loads query)  ->  SegmentEditor key={id}   (creates the store once)
    BuilderContext
      EditorBody (writers)  or  ReadOnlyBody (viewer, analyst)
        FeedPipelineLink, CopilotSheet > CopilotPanelLazy (lazy) > CopilotPanel > DiffView
        SegmentBuilder.tsx
          LiveAnnouncer (shared/a11y)
          RuleGroupEditor.tsx (memo, calls itself)
            DragHandle.tsx
            RuleConditionRow.tsx (memo)
              Combobox (field), Select (operator)
              value editor from field-registry.ts: value-editors.tsx
                String / Number / Date / Enum (EnumMultiSelect.tsx) / Event
          aside: AudienceEstimate.tsx, SegmentSummaryPanel.tsx
        ConflictDialog, UnsavedChangesDialog

Co-pilot page: features/copilot/pages/CopilotPage.tsx
  CopilotPanel.tsx (+ useCopilot hook, localEngine, guard)
    NotesList, pre (streamed JSON), RejectedBox, DiffView
```

## Where the state lives

| State | Lives in | Why there |
|---|---|---|
| Segment list, one segment, field catalog, estimate | TanStack Query (keys above) | Server data: caching, abort, retry, invalidation |
| List search text `q` | URL (`?q=`) via `useSearchParams` | Shareable, survives reload; `replace` so typing adds no history entries |
| Rule tree, saved copy, details, version, undo and redo history | Zustand **vanilla store, one per editor or wizard** (`createBuilderStore` in [store.ts](../../apps/portal/src/features/segments/store.ts)), passed by `BuilderContext` | Many rows read small slices; two editors never share state; not global |
| "Dirty" (unsaved) flag | Derived: `root !== savedRoot` or `details !== savedDetails` | Never store what you can compute. Undo back to the saved tree makes it clean again |
| Validation issues | Derived in render with `useMemo` (`useTreeIssues`) and shared by `IssuesContext` | Cheap (max 40 rules) and always in sync |
| Save status (idle, saving, saved, error, conflict) | local `useState` in `useAutosave` | Only this page needs it |
| Autosave on/off | local `useState` in `EditorBody` | UI toggle |
| Wizard step, reached step, submit phase | `useReducer(wizardReducer)` ([wizard-machine.ts](../../apps/portal/src/features/segments/wizard-machine.ts)) | Illegal moves become impossible |
| Wizard name, description, status, schedule | react-hook-form + `zodResolver` | Flat fields with per-step validation |
| Drag state | context from `usePointerDrag` | Needed by rows and drop zones only |
| Co-pilot state (idle, streaming, ready, rejected, stopped, failed, accepted) | `useReducer(copilotReducer)` in `useCopilot` | State machine; stale streams are dropped by a run id |
| Sentence text, answer quality, "busy" in the panel | local `useState` | Panel only |
| Sheet open or closed | local `useState` in `CopilotSheet` | Closed after accept |
| Role, token, flags | Redux (`session`, `flags` slices); token also in `localStorage` `atlas.token` | Shell-wide; see the auth chapter |
| Mock segment data | mock server module memory + `localStorage` key `atlas.mock-segments` | Survives reload. Each browser tab has its **own** copy in memory |

## How it works, step by step

### A. Editing a rule and autosaving

1. User ticks a value in `EnumValueEditor`. The row calls `actions.updateCondition(path, next)` ([RuleConditionRow.tsx](../../apps/portal/src/features/segments/components/RuleConditionRow.tsx)).
2. The store's `edit('Edit value', fn, 'value:<nodeId>')` runs a pure function from the domain (`updateNodeAt` in [tree.ts](../../packages/domain/src/segments/tree.ts)). It returns a new root that **shares** every unchanged node with the old one.
3. The edit becomes a `Command { apply, revert, coalesceKey }` and goes to `createHistory().execute` ([history.ts](../../packages/domain/src/history/history.ts)). Same key within 1,000 ms merges with the previous step. Leaving the input calls `breakCoalescing`.
4. Zustand notifies subscribers. Only memoised rows whose props changed re-render (the node object, plus a joined string of issue codes, so `memo` works).
5. `useTreeIssues` re-validates (`validateSegment`) for the red text and the issue count. `useAudienceEstimate` debounces the root 400 ms, checks that the **debounced** tree is valid (`isValid`), and only then the new key starts `POST /segments/estimate`. The old request is aborted. The old number stays on screen, dimmed (`isPlaceholderData`).
6. `useAutosave`: when dirty and valid (and name has 2+ characters), a 1.5 s timer starts. Every change restarts it.
7. The timer calls `updateSegment` (`PUT`, with `version` from the store). The mock `updateSegment` in [store.ts](../../packages/mock-server/src/segments/store.ts) compares versions; equal means save and `version + 1`.
8. `onSuccess`: `markSaved(sentRoot, sentDetails, saved.version)`. It marks the **sent** tree as saved, not the current one, because you may have typed while the request ran. Then `setQueryData(detail)` and invalidate the lists.

### B. The 409 conflict

1. A teammate (here: the simulate button, `simulateTeammateEdit` in the mock store) saves, so the server version is now ahead of yours.
2. Your PUT carries the old version. Server answers `409 version_conflict` and saves nothing.
3. `useAutosave.onError` sees `status === 409` and sets status `conflict`. The autosave timer is paused while in `conflict`. `ConflictDialog` opens (`mustChoose`: Escape and outside click do nothing).
4. **Keep mine**: fetch the latest detail with `staleTime: 0`, then PUT your tree using **that** version. If someone saved again, you get a second 409 and the dialog stays.
5. **Take theirs**: fetch the latest, `actions.reset(root, details, version)`. History is cleared and the editor is clean.
6. The 409 body only says "conflict"; the client fetches the current copy itself.

**How the e2e test triggers it** ([segments.spec.ts](../../apps/portal/e2e/segments.spec.ts)): after creating a segment in the wizard, it (1) turns the **Autosave** switch off, (2) clicks **Simulate a teammate's edit**, (3) changes the Name, (4) clicks **Save**, (5) expects the dialog "Someone else saved this segment", (6) clicks **Keep mine**, (7) expects "All changes saved" and "Version 3".

**How Omar triggers it by hand:** use the **Simulate a teammate's edit** button, then change anything and wait 1.5 s (autosave on) or press Save (autosave off). **Two tabs do not work.** I tried: both tabs saved with `200`. Each tab runs its own copy of the mock server in memory, so tab B never sees tab A's version. (A reload only reads what the last save wrote into `localStorage`.)

### C. Co-pilot: sentence to accepted rules

1. User types a sentence and presses Enter or Ask. `CopilotPanel` calls `ask(sentence, quality)` from `useCopilot` ([useCopilot.ts](../../apps/portal/src/features/copilot/hooks/useCopilot.ts)). It aborts any running request, makes a new `AbortController`, increments a run id, dispatches `start` (status `streaming`).
2. `localEngine.ask` ([local-engine.ts](../../apps/portal/src/features/copilot/engine/local-engine.ts)) is an `async function*`. It calls `parseCopilotSentence` ([parse.ts](../../packages/domain/src/copilot/parse.ts)): normalise the text, run the rules in a fixed order (each rule finds its phrases and masks them so a later rule cannot reuse the words), attach time windows ("last week" = 7 days; default 30 days with a note), split OR clauses, merge list fields ("Dubai or Doha" is one "is any of" rule), build the tree with `createGroup`.
3. It yields one `notes` chunk ("gold" → Loyalty tier, "dubai" → City, "bought" → Made a purchase), then the JSON text cut into small tokens (`tokenizeAnswer`, pieces of at most 6 characters) with a 12 ms pause each. The pause is artificial and says so in the UI.
4. The hook dispatches one action per chunk; the panel shows the growing JSON. **Stop** aborts the signal; the generator throws `AbortError`; the reducer goes to `stopped`.
5. When the stream ends, the `finish` action runs `checkAnswer` ([guard.ts](../../apps/portal/src/features/copilot/engine/guard.ts)): `JSON.parse` (result is `unknown`), then `parseSegment` (zod shape check, then `validateSegment` meaning check). Result: `ready` with a trusted `SegmentGroup`, or `rejected` with `notJson` or `invalid`.
6. Only `ready` shows `DiffView` and Accept. `DiffView` uses `segmentToLines` and `diffLines` (an LCS line diff, [diff.ts](../../packages/domain/src/copilot/diff.ts)). In the editor the diff compares to your current rules; on `/copilot` it compares to nothing (all lines added).
7. **Accept in the editor sheet:** `actions.edit('Co-pilot rules', () => proposed)`. This is **one** undo step, so one Undo restores the old tree. Then a toast, and the sheet closes. Autosave then saves it like any other edit.
8. **Accept on `/copilot`:** `onAccept` builds a draft (`draftFromAnswer`), `POST /api/segments`, invalidates `['segments']`, shows a toast, and navigates to `/segments/seg_N`. Without `segments:write` the button is disabled and a reason is shown.
9. The "Answer quality" select makes the engine return a **cut-off JSON** or an **unknown operator** on purpose. I tried both: the guard refuses them ("The answer is not complete JSON (it was cut off)..." and "The answer does not have the shape of a segment...") and nothing is applied.

### D. Create wizard

1. `Next` calls `trigger([...STEP_FIELDS[step]])` (react-hook-form + zod). Only if valid is `NEXT` sent to `wizardReducer`. On the rules step it checks the rule tree instead (an empty root group shows "Fix the highlighted rules before you continue.").
   The alert is **derived**: `rulesChecked` (state: "Next was pressed on this step") AND "the tree is invalid now" (`validateSegment` on the live tree).
   So it disappears the moment the rules become valid, without another press of Next. (Before, `rulesError` was stored state set
   only by Next, so it stayed on screen next to a valid estimate.) Test: "hides the rules alert as soon as the rules become valid".
2. After each step change focus moves to the new step's h2.
3. On the review step the estimate runs with `sampleLimit: 500` and fills `PreviewList`.
4. `Create segment`: `SUBMIT` (only allowed from review and not twice), `POST /api/segments`, `SUBMIT_OK`, invalidate lists, toast, `navigate('/segments/seg_N', { replace: true })`. A ref (`finished`) lets this navigation pass the unsaved-changes blocker. `SUBMIT_FAIL` shows the error in the form.

## Patterns and best practices here

- **Discriminated unions + mapped types** → [types.ts](../../packages/domain/src/segments/types.ts): `OperatorValueMap` says, for each field type, which operators exist and what value each needs. A wrong pair (`number` + `contains`) does not compile. Condition = union over `fieldType`.
- **Zod schemas that agree with the types** → [schema.ts](../../packages/domain/src/segments/schema.ts): the same schema guards API bodies, the wizard form, pasted JSON and the Co-pilot's output.
- **One validation function for client, server and Co-pilot** → `validateSegment` / `parseSegment` in [validate.ts](../../packages/domain/src/segments/validate.ts). Limits: `MAX_CONDITIONS = 40`, `MAX_GROUP_DEPTH = 4` (in [tree.ts](../../packages/domain/src/segments/tree.ts)).
- **Composite pattern / recursive component** → `RuleGroupEditor` renders groups and rows; keys are node ids, not indexes (indexes change when rules move).
- **Immutable edits with structural sharing + `memo`** → `tree.ts` and the two memo components. Props are the node plus plain strings, and the store's `actions` object never changes, so memo is not broken.
- **Store per instance (Zustand vanilla + context)** → `createBuilderStore`, `useBuilder`. Selectors per row.
- **Command pattern for undo** → `edit()` builds `{ apply, revert, coalesceKey }`; the shared `createHistory` (max depth 100, coalesce window 1,000 ms). A no-op edit creates no step.
- **Registry (open/closed)** → [field-registry.ts](../../apps/portal/src/features/segments/field-registry.ts): field type → operators + value editor. New type = one entry.
- **Keyboard drag alternative + live region** → `DragHandle.tsx`: pointer drag via `usePointerDrag`, or ArrowUp/ArrowDown on the handle (`moveNodeBy` in the domain walks the tree in reading order). Observed announcement: "Moved 1: City to position 1 in group level 2." and "1: City cannot move further." Focus is put back on the handle with `focusLater`.
- **Focus management** → after remove, focus goes to the group's "Add rule"; after add, to the new field picker; after undo, to the Rules heading if focus was lost (`keepFocus` in `SegmentBuilder.tsx`).
- **Debounce + abort + `keepPreviousData`** → `useAudienceEstimate.ts`. Stale number is dimmed; a hidden `aria-live` region announces only settled numbers.
- **Optimistic update with rollback** → `SegmentListRoute.tsx` (`patchLists`, `onMutate`, `onError`, `onSettled`).
- **Optimistic concurrency** → `version` in the PUT, 409 in the mock, a user decision in the client.
- **Prefetch on intent** → hover and focus on a name call `queryClient.query(segmentDetailQuery(...))`.
- **Query-options factories + key factory** → `segmentKeys`, `segmentListQuery`, ... in `api.ts` (repository pattern).
- **State machine in `useReducer`** → `wizardReducer` (events ignored when not allowed) and `copilotReducer`. The Co-pilot reducer runs the guard because the guard is pure.
- **Form library for flat fields, store for the tree** → wizard route (two state homes, joined in the review step).
- **Route guards as layout routes** → `index.ts` of segments: `RequirePermission` then `RequireFlag` wrap `/segments/new`.
- **Unsaved-changes guard** → `useBlocker` (in-app navigation) and `useBeforeUnload` (reload and close).
- **`key={id}` to reset component state** → editor creates a fresh store per segment.
- **Lazy chunks** → route modules are `lazy`; `CopilotPanelLazy` is `React.lazy`, so the Co-pilot code loads only when the sheet first opens.
- **Dependency inversion for the engine** → [engine/types.ts](../../apps/portal/src/features/copilot/engine/types.ts): `CopilotEngine.ask()` returns an `AsyncIterable`. A real model could replace the parser without changing the UI.
- **Async generator + AbortSignal** → `local-engine.ts` (`abortableDelay` removes its listener so none leak). A run id in `useCopilot` drops chunks from older runs.
- **Human in the loop** → generated output is only a proposal: guard, then diff, then explicit Accept.
- **Feature boundary** → the editor imports only `@/features/copilot/index.ts` and `@/features/pipelines/index.ts` (`newPipelineForSegmentPath`); Co-pilot has its own tiny `createDraftSegment` instead of importing the segments feature's internals.
- **Accessibility** → live regions, labelled regions per group level, `aria-busy`, text markers in the diff (not only colour), `rtl:-scale-x-100` on arrows.

## Roles: what changes

| Role | Segments list | Editor | Create wizard | Co-pilot | Segment to pipeline link |
|---|---|---|---|---|---|
| admin (all permissions) | Full: New segment, Duplicate, Delete | Full editor, autosave, Save, Co-pilot sheet | Allowed | Nav link, page, sheet, can Accept | Shown ("Feed from a pipeline") |
| marketer (`segments:write`, `copilot:use`, no `pipelines:write`) | Same as admin | Full editor + Co-pilot sheet | Allowed | Nav link, page, sheet, can Accept | **Not shown** (observed 0 links) |
| analyst (`segments:read`, `pipelines:write`, no `segments:write`, no `copilot:use`) | List only: no New segment button, no Actions column | **Read-only**: note "You can view this segment. Editing needs the segments:write permission.", summary panel + estimate, no Save, no Add rule, no Co-pilot | `/segments/new` shows "No access ... does not have the permission segments:write" | No nav link; `/copilot` shows "No access ... copilot:use" | Shown. Opens `/pipelines?segment=<name>` with the New pipeline dialog already open and filled |
| viewer (`segments:read` only) | Same as analyst; no Pipelines in the nav | Read-only, same as analyst | No access | No nav link; No access page | Not shown |

Server side, the same rules apply even if the UI hides a button. I sent a PUT and a POST as the viewer by hand: both returned `403 forbidden`. The estimate and the field list need only `segments:read`, so read-only roles still see a live estimate. The Co-pilot and wizard also need their flags (`copilot`, `segment-wizard`, both on by default). An admin can switch them off in the Dev panel.

## Things to test like a pro

- **Slow network.** Open the **Developer panel** (gear icon in the header). Raise "Maximum latency (ms)" to about 1,500. Change a rule: the estimate dims ("Updating…"), the old number stays, and on a fast second change the first request is aborted. Autosave status shows "Saving…" and Save shows a spinner.
- **Server errors.** Raise "Error rate (%)" in the Dev panel. Open the list: error state with Retry. Edit a rule: autosave shows "Save failed: ..." and does **not** retry the same data in a loop; the next edit retries. 5xx and network errors are retried up to 2 times for queries, never for the PUT.
- **409.** See step B above. Also try Escape inside the conflict dialog: nothing happens. Try Keep mine twice in a row after pressing Simulate again.
- **Invalid tree.** Add a rule and leave it empty: red text on the rule, "Problems to fix: 1", no estimate, no autosave. A group nested to level 4 disables **Add group** ("Groups can be nested at most 4 levels deep. Add a rule here instead."). I confirmed this: 3 nested adds, then the button is disabled. The 40-rule limit is enforced by `validateSegment` (issue `tooManyConditions`), I read it in code but did not click 41 rules.
- **Empty states.** Search for `zzz`: "no results" empty state. Delete all three segments: empty state.
- **Keyboard only.** Tab to a drag handle, press ArrowUp or ArrowDown (rule moves, polite announcement, focus stays). Ctrl+Z and Ctrl+Shift+Z work when focus is inside the builder but **not** inside a text input (the input keeps native undo). Add rule moves focus to the new rule's field picker. In the wizard, a new step moves focus to its heading.
- **Co-pilot sentences.** Try the three examples. Try "Customers in Doha or Kuwait City who did not log in for 60 days" (3 lines added). Try nonsense: the notes list shows words it did not understand (kind `notUnderstood`). Try Arabic text (the parser accepts simple Arabic). Press Stop in the middle of a stream.
- **Co-pilot guard.** Switch "Answer quality" to Cut-off JSON, then Unknown operator. Both are refused, and no Accept button appears.
- **Unsaved changes.** Edit and quickly click another page link (within 1.5 s with autosave off): "leave?" dialog. Reload the tab: browser warning.
- **Arabic and RTL.** Click the Language button. The page flips to RTL (`<html dir="rtl">`), the Save button reads "حفظ", arrows mirror. The JSON box in the Co-pilot stays left-to-right on purpose (`dir="ltr"`). The e2e test also runs axe in Arabic.
- **Dark mode.** Toggle the theme: the dashed group borders, the warning border of a NOT group and the diff colours must stay readable.
- **Deep link and back button.** Reload on `/segments/seg_1` works (token is in `localStorage`). From the wizard, after Create, the Back button does not return to the finished wizard (`replace: true`). Opening a missing id (e.g. `/segments/seg_999`) shows "not found" (404 path in the route).
- **Reset the mock data.** Delete the `atlas.mock-segments` key from `localStorage` and reload.

## Say it in the interview

1. **"How do you make a wrong operator and value pair a compile error?"** One type map: field type → operator → value type. A mapped type turns it into a union of legal `{ operator, value }` pairs, and conditions are discriminated by `fieldType`. So `number` plus `contains` does not compile, and a `switch` on `fieldType` narrows the value.
2. **"Why validate on the client and the server?"** The client check is for the user: it shows the problem next to the rule and saves requests. The server cannot trust the client, so it runs the same domain function again and returns 422. One shared function keeps both in agreement, and the Co-pilot output has to pass it too.
3. **"How does the recursive editor stay fast?"** Edits are immutable with structural sharing, so only nodes on the path to the change get new identities. Group and row components are `memo`, their props are the node and plain strings, and the store's actions are a stable object. Only the changed path re-renders.
4. **"Explain the 409 flow."** Each segment has a `version`. A save sends the version it is based on. If the server is ahead, it answers 409 and saves nothing. We pause autosave and ask the user: Keep mine refetches the latest version and saves on top of it; Take theirs loads the server copy and clears history. Never a silent overwrite.
5. **"Is the Co-pilot an AI?"** No. It is a rule-based parser with word lists, in the domain package, running in the browser, and it makes no network call. The UI is built as if it were a model: an async iterator streams tokens, there is a Stop button, and the answer goes through `parseSegment` before anything is shown. A real model would plug in behind the same `CopilotEngine` interface.
6. **"How do you stop a bad generated answer from doing damage?"** Treat it as untrusted input: `JSON.parse` returns `unknown`, then zod checks the shape and `validateSegment` checks the meaning. If that fails the user sees why and nothing is applied. If it passes, the user still sees a diff and must accept, and accept is one undo step.
7. **"How does undo not create 30 steps for 30 keystrokes?"** Each edit is a snapshot command with a coalesce key like `value:<nodeId>`. A second edit with the same key within one second merges into the previous step, and leaving the input ends the merge.

## Open these files first

1. [packages/domain/src/segments/types.ts](../../packages/domain/src/segments/types.ts): the typed rule tree and `OperatorValueMap`. Everything else is built on it.
2. [apps/portal/src/features/segments/store.ts](../../apps/portal/src/features/segments/store.ts): the builder store, commands, undo, dirty check.
3. [apps/portal/src/features/segments/hooks/useAutosave.ts](../../apps/portal/src/features/segments/hooks/useAutosave.ts) and [useAudienceEstimate.ts](../../apps/portal/src/features/segments/hooks/useAudienceEstimate.ts): debounce, abort, version check, 409.
4. [apps/portal/src/features/segments/routes/SegmentEditorRoute.tsx](../../apps/portal/src/features/segments/routes/SegmentEditorRoute.tsx): how the page wires it all, plus the Co-pilot sheet.
5. [apps/portal/src/features/copilot/hooks/useCopilot.ts](../../apps/portal/src/features/copilot/hooks/useCopilot.ts), then [engine/local-engine.ts](../../apps/portal/src/features/copilot/engine/local-engine.ts) and [packages/domain/src/copilot/parse.ts](../../packages/domain/src/copilot/parse.ts): the stream, the guard and the parser.

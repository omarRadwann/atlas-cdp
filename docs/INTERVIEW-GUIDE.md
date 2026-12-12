# Atlas CDP: interview guide

This guide helps you prepare to talk about Atlas in a senior front-end interview. It gives you a
short spoken tour, the interview questions from every feature README in one place, and answers to
the architecture questions that come up most often. All data in Atlas is invented, and the back end
is a mock that runs inside the browser with MSW (Mock Service Worker).

To learn the app page by page with it open next to you, start with the
[walkthrough](walkthrough/00-START-HERE.md). Use this guide for the final revision.

## 1. 60-second tour

Say this out loud until it feels natural. Every claim in it is backed by code in this repo.

> Atlas is a study project: the front end of a customer data platform, with invented data. It has
> seven products. Customers lists 100,000 people and opens a Customer 360 profile. The
> identity graph explorer shows how emails, phones and devices link to people, with React Flow for
> small graphs and a canvas renderer for a 5,000-node sample. There is a segment builder with nested
> AND/OR rules, a pipeline editor on React Flow, and a live dashboard fed by a WebSocket. A co-pilot
> turns a sentence into a segment; it is a local parser, not an AI model. A Learn hub has live
> demos. It is a pnpm monorepo with React 19 and strict TypeScript. Each feature is a folder with a
> manifest that the shell finds by glob. Redux Toolkit holds app state,
> Zustand holds editor state, and TanStack Query holds server data. MSW mocks the API and the
> WebSocket. Tests use Vitest, React Testing Library and MSW; Playwright runs axe on every route;
> and CI checks a bundle budget.

### How to talk about Atlas honestly

- Call it what it is: a **study project** with invented data, not work for a client or employer.
  Your production experience comes from your real jobs; Atlas shows how you think about the same
  problems.
- If you are asked how it was built, say it plainly: you designed what it should cover and built it
  with an AI coding assistant, then read, ran and questioned the code to learn from it. Do not claim
  you typed every line.
- Only bring up a file or a number you have opened and can explain. If you have not read a part
  yet, say "I have not gone deep on that part" rather than guess.
- Never quote a performance number from memory. Open the page, turn on the meter, and read the
  number you see. The bundle numbers below come from `pnpm size` and change when the code changes.

## 2. Questions by feature

These are the questions from each feature README, with the answers shortened to the key points.
Read the README for the full answer and the file to open.

### Customers and Customer 360

Source: [customers/README.md](../apps/portal/src/features/customers/README.md)

**1. Offset or cursor pagination: when do you pick which?**
Offset paging lets users jump to any page and see a total, which suits admin tables and shared
links, but the server must count every match and rows can repeat or be skipped when data changes.
Cursor paging is stable under inserts and can stop when the page is full, so it suits feeds and
infinite scroll, but it cannot jump to page N. This feature shows both on the same data.
*Pocket:* "Offset for jumping and totals, cursors for stable endless feeds."

**2. What does `placeholderData: keepPreviousData` do, and why not just show a spinner?**
While the new key has no data, it shows the last key's data and sets `isPlaceholderData`. We dim
the table and mark it `aria-busy`, so the user keeps their place. It works within one observer, and
we keep it out of the shared query options because prefetching uses them too.
*Pocket:* "Keep the old page dimmed while the new one loads; no layout flash."

**3. How do you cancel stale search requests?**
The input debounces the write to the URL, so fewer keys are created. Every `queryFn` passes
TanStack's `signal` to `fetch`, so when the key changes the old request is aborted. A slow answer
for "ai" can never overwrite the answer for "aisha".
*Pocket:* "Debounce reduces requests; the query signal aborts the ones that are no longer needed."

**4. Why put filters in the URL instead of component state?**
The URL is shareable, survives refresh, and the back button undoes a filter. Each field is parsed
with zod, so a bad value falls back without losing the others. Typing uses `replace`, paging and
filters use `push`, and any change other than the page resets the page to 1.
*Pocket:* "The URL is the state; parse it with a schema, write only what differs from the default."

**5. Walk me through an optimistic update with rollback.**
In `onMutate`: cancel queries for exactly that customer key, snapshot the cached customer, write
the new consent value, and return the snapshot. `onError` puts the snapshot back and shows a toast.
`onSettled` invalidates the key so the cache ends with the server's truth.
*Pocket:* "Cancel, snapshot, write; roll back on error; refetch on settle."

**6. When would you NOT use an optimistic update?**
When the result is hard to predict or other systems depend on it. Tags drive segments, so the tags
panel waits for the server and writes the returned customer with `setQueryData`. It never shows a
value the server rejected and needs no rollback code.
*Pocket:* "Optimistic for cheap, predictable toggles; pessimistic for data others depend on."

**7. How does virtualization work, and what breaks for accessibility?**
The virtualizer renders only the rows in view plus a few extra, with spacers that keep the
scrollbar the right size. Screen readers can lose the real size and keyboard users cannot scroll a
plain div. The grid sets `aria-rowcount`/`aria-rowindex`, the scroll box is focusable, and there is
a "Load more" button and a polite live region.
*Pocket:* "Render only what is visible, but tell assistive tech the real size and keep a keyboard path."

**8. How does infinite loading avoid duplicate or runaway requests?**
`fetchNextPage` runs only near the end, when there is a next page, no fetch is running and the last
page did not fail. Without these guards, scroll events would start the same page again and again.
The infinite query also gets a longer stale time, because a refetch reloads every loaded page.
*Pocket:* "Guard fetchNextPage with hasNextPage, isFetchingNextPage and the error flag."

**9. Why one Suspense and error boundary per panel?**
With one boundary, the slowest request decides when anything shows, and one failure blanks the
page. Per panel, each part appears when ready and fails alone with its own retry. The retry must
reset both the boundary and the query error (`QueryErrorResetBoundary`).
*Pocket:* "Boundaries per panel: slow parts wait alone, broken parts fail alone."

**10. Several panels need the same customer. Do you lift the fetch and pass props?**
No. Each panel calls `useCustomer(id)` with the same key, and TanStack Query de-duplicates the calls
into one request and one cache entry. This avoids prop drilling and makes per-panel Suspense
possible.
*Pocket:* "Same key, same request: the cache is shared, so we do not drill props."

**11. How do you design query keys?**
From general to specific with one factory: `['customers']`, then lists, then
`['customers','detail',id]` with its children. Invalidating `customerKeys.lists()` refreshes both
list modes. `cancelQueries` on a detail key also matches its children by prefix, so the optimistic
update uses `exact: true`.
*Pocket:* "Hierarchical keys from one factory, so a prefix invalidates exactly what I mean."

**12. How is personal data protected here?**
The server masks emails and phones unless the session has `pii:read`, so real values never reach
that browser. The mock returns 403 for writes without `customers:write`; the UI only disables the
controls. UI checks are for experience; the server is the real guard.
*Pocket:* "Mask on the server; the UI explains, it does not enforce."

### Identity graph explorer

Source: [identity-graph/README.md](../apps/portal/src/features/identity-graph/README.md)

**1. When do you draw a graph with the DOM, and when with canvas?**
DOM nodes get focus, screen reader names, CSS and events for free, but each one costs layout and
memory. Canvas is one element and cheap for many nodes, but you rebuild hit testing, focus, labels
and accessibility by hand. Atlas uses React Flow up to 2,000 nodes and canvas for the large sample,
behind one renderer interface.
*Pocket:* "DOM for rich, accessible, small graphs; canvas for big ones, and I rebuild hit testing and a11y."

**2. Why run the force layout in a Web Worker?**
A force layout runs hundreds of ticks over every node and link; on the main thread it blocks input.
In a worker the page only receives positions, sent as a transferred `Float32Array` with no copy.
If workers fail, the same engine runs on the main thread.
*Pocket:* "Heavy loops off the main thread; send typed arrays and transfer them."

**3. How does the worker protocol avoid stale results?**
Every `start` carries a new `runId`, every positions message is tagged with it, and the page ignores
old runs. The worker also ignores `stop` or `reheat` for an old run. Messages are checked with type
guards on both sides, because `postMessage` data is `unknown`.
*Pocket:* "Tag every run with an id and drop anything from an old run."

**4. How does click hit testing work on a canvas?**
Node positions go into a quadtree (d3-quadtree). The mouse position is converted from screen to
world coordinates, and the quadtree finds the nearest node within a radius. It is rebuilt only when
positions change.
*Pocket:* "Screen to world, then a quadtree nearest-point search within a radius."

**5. What is viewport culling and level of detail?**
Culling draws only nodes inside the visible area (plus a margin) and links with a visible end.
Level of detail draws dots instead of shapes when zoomed out, and no labels below a zoom level, with
a cap of 150 labels. Both rules live in a pure, unit-tested `planFrame` function.
*Pocket:* "Draw only what is visible, and less detail when it is small."

**6. How do you make a graph keyboard accessible?**
React Flow nodes use a roving tabindex, so Tab enters the graph once. Arrow keys move to the closest
node in that direction, Enter expands, Escape clears. The canvas is one `role="application"` element
with help text and a live region, and every pointer action also has a button or key.
*Pocket:* "Roving tabindex, spatial arrow keys, and a live region for the canvas."

**7. How do merge and split support undo?**
The server answers a merge with an invertible patch, so undo applies the inverse locally. Each
command also stores the server call for each direction: a merge is undone by a split, and a split
by a merge. Undo is optimistic and rolls back if the server call fails.
*Pocket:* "Invertible patches for the screen, and a stored server call for each direction."

**8. Why is the merge itself pessimistic when undo is optimistic?**
A merge changes data that segments and pipelines depend on, and the server may refuse it. Undo
reverses a change the server already accepted, so it almost always works and users expect it to be
instant. We still roll back when it fails.
*Pocket:* "Wait for the server on risky changes; be instant on safe, expected ones."

**9. Why put the layouts behind a strategy interface?**
Force, radial and layered layouts differ a lot, but renderers only need positions. Each strategy
takes the same input and returns a `Float32Array`, and the page picks one by id from the URL. A new
layout is one file and one registry line.
*Pocket:* "Same input, same output, swappable by id: the Strategy pattern."

**10. How do you handle RTL in a graph?**
The graph is a picture, so we do not mirror it with CSS; that would also flip the minimap and
controls. The graph area is `dir="ltr"`, and the layered and radial layouts mirror themselves in
RTL. Everything around the graph follows the page direction.
*Pocket:* "Keep the drawing LTR and let the layouts mirror their meaning."

**11. Why is BFS limited by depth and node count?**
Identity graphs have hubs, so a deep search can pull in a large part of the graph. BFS returns the
nearest nodes first, so a node cap keeps the most relevant part. The response says `truncated`, and
the page tells the user.
*Pocket:* "BFS gives nearest first, so a depth and node cap keeps what matters and we say we cut."

**12. Why does the canvas keep camera and hover in refs, not state?**
Pan, zoom and hover change many times per second; as state, every mouse move would re-render the
tree. In refs, a mouse move only schedules one `requestAnimationFrame` draw. State is kept for what
the page must see, like the selected node.
*Pocket:* "Per-frame values in refs with one rAF redraw; React state only for what the page needs."

### Segments (segment builder)

Source: [segments/README.md](../apps/portal/src/features/segments/README.md)

**1. How do you make an invalid operator/value pair a compile error?**
One type map, `OperatorValueMap`, links field type to operator to value type. A mapped type turns
it into a union of only the legal `{ operator, value }` pairs, discriminated by `fieldType`. Type
tests with `@ts-expect-error` lock this in.
*Pocket:* "One type map, mapped into a union of legal pairs, discriminated by field type."

**2. Why do the client and the server both validate the tree?**
Client validation is for the user: it shows problems next to the rule and stops pointless
requests. The server cannot trust the client, so it parses with zod and runs `validateSegment`
again, returning 422. Both sides share the same domain function.
*Pocket:* "Client validation is UX; server validation is security; one shared function keeps them in sync."

**3. How does the recursive editor avoid re-rendering the whole tree on each keystroke?**
Edits use structural sharing, so only nodes on the changed path get new objects. The group and row
components use `memo`, their props are the node plus strings, and actions come from a stable store
object. Unchanged subtrees skip rendering.
*Pocket:* "Structural sharing + memo + stable props: only the changed path re-renders."

**4. How does undo work, and why does typing not create 30 undo steps?**
Each edit is a command holding snapshots of the old and new root, which are cheap with structural
sharing. Value edits carry a coalesce key, and edits with the same key within 1 second merge.
Leaving the input breaks the coalescing.
*Pocket:* "Snapshot commands, merged by a key inside a time window."

**5. How do you give drag and drop a keyboard alternative?**
Every row has a handle button: a pointer drags it, and ArrowUp or ArrowDown moves it. `moveNodeBy`
walks the tree in reading order, into and out of groups. Each move is announced in a polite live
region, and focus returns to the handle.
*Pocket:* "A handle button: pointer drags it, arrow keys walk it through the tree, a live region says where it went."

**6. What happens to focus when the focused element disappears?**
Focus falls to `<body>` and keyboard users lose their place. So removing a rule focuses the group's
"Add rule" button, adding a rule focuses its field picker, and after undo/redo the Rules heading gets
focus if it was lost. A test caught a bug where the second Ctrl+Z did nothing.
*Pocket:* "Never let focus fall to body: decide where it goes after every removal."

**7. How does the live estimate stay responsive against a slow endpoint?**
The tree is debounced by 400 ms and the query runs only on a valid tree. The `AbortSignal` cancels
old requests, and `keepPreviousData` keeps the last number dimmed. The live region announces only
settled numbers.
*Pocket:* "Debounce, abort the old request, keep the old number dimmed, announce only final values."

**8. Explain the 409 flow. Why not just retry?**
A PUT sends the version the edits are based on; if the server has a newer one it returns 409 and
saves nothing. A blind retry would overwrite the teammate's work. So autosave stops and the user
picks "Keep mine" or "Take theirs".
*Pocket:* "Optimistic concurrency: send the base version, a 409 means ask the human."

**9. Why is the wizard a reducer and not a few booleans?**
Separate flags can reach impossible combinations, like submitting from step 1. A reducer with a
tagged `phase` lists the legal transitions and ignores illegal events, so double clicks are
harmless. react-hook-form holds the values, and each step validates only its own fields.
*Pocket:* "Model steps as a state machine so impossible states cannot be represented."

**10. How does an optimistic delete roll back correctly?**
`onMutate` cancels in-flight list queries, saves every cached list, and removes the row. On error
the saved lists go back with a toast; `onSettled` always invalidates the lists. Duplicate works the
same way with a temporary row.
*Pocket:* "Cancel, snapshot, patch; restore on error; always refetch when settled."

**11. Where does this design break at scale?**
The estimate scans a sample, so it is not exact; a real system would send `segmentToQuery` to a
warehouse and cache counts. Snapshot undo keeps up to 100 roots, and the rule limit (40) and depth
limit (4) keep the UI usable. Field labels would come from the server per tenant.
*Pocket:* "Sample estimate, bounded trees and a static catalog: fine here, would move server-side at scale."

### Pipelines (React Flow canvas)

Source: [pipelines/README.md](../apps/portal/src/features/pipelines/README.md)

**1. What is a "controlled" React Flow, and why did you choose it?**
You own the `nodes` and `edges` arrays; React Flow sends changes and you decide what to apply. Here
the arrays live in a Zustand store, so the canvas, side panel, autosave and undo read the same data.
In React Flow 13 the changes come as a `NodeChangeset` that applies itself with `applyTo`.
*Pocket:* "I own the arrays; React Flow suggests changes and I decide which ones happen."

**2. Why must `nodeTypes` and `edgeTypes` be defined outside the component?**
React Flow compares `nodeTypes` by reference. An inline object is new on every render, so React Flow
remounts every node, which loses focus and is slow. Module scope keeps one object.
*Pocket:* "A new `nodeTypes` object each render remounts every node; keep it at module scope."

**3. How do you make undo/redo work with a drag that fires sixty events a second?**
Drag frames are applied but not recorded; the first one remembers the start positions. The final
change records one "move" command. Arrow-key moves use a coalesce key, so quick presses merge into
one step, and selection changes are never recorded.
*Pocket:* "Apply every drag frame, record only the drop, merge quick arrow presses."

**4. How does `isValidConnection` work, and how do you tell the user why a link is refused?**
It calls the domain's `checkConnection`, which checks the node, the port types, a free input,
duplicates and loops. A boolean cannot carry a reason, so `onConnectEnd` runs the check again and
stores the reason for a banner and a screen reader. The connection line also turns red with the
reason.
*Pocket:* "The domain says yes or no with a reason; React Flow uses the yes/no, the UI shows the reason."

**5. How do you detect that a new edge would create a cycle?**
A new edge from A to B makes a loop when A can already be reached from B, so one depth-first search
from B answers it. The full validator uses a topological sort (Kahn's algorithm): nodes it cannot
place are in a cycle.
*Pocket:* "Adding A->B loops if B already reaches A; one DFS answers it."

**6. What are the common React Flow performance pitfalls, and what did you do about them?**
Every drag frame makes a new `nodes` array. Custom nodes and edges are memoized, each node reads its
run status with a narrow selector, and a "structure selector" keeps validation from rerunning when
only positions change. `nodeTypes` and other props are module constants.
*Pocket:* "Memo nodes, narrow selectors, stable props, and skip work when only positions change."

**7. How do custom handles carry port types?**
Each `Handle` id equals the port id from the catalogue, and React Flow puts it in the connection as
`sourceHandle` and `targetHandle`. The validator looks up the port's type from the kind and id. The
handle's colour and `aria-label` come from the type too.
*Pocket:* "Handle id = port id; the catalogue knows the port's type."

**8. How does autosave avoid overwriting someone else's changes?**
Every save sends `baseVersion`; if the server version differs, it answers 409 and the editor shows
"keep mine" or "take theirs". Saves are debounced by 1.5 s and only one runs at a time. A `revision`
counter tells whether new edits arrived during a save.
*Pocket:* "Optimistic locking: send the version you edited, get 409 if someone saved first."

**9. How is the config form generated from a zod schema?**
`z.toJSONSchema` turns each kind's zod object into JSON Schema, and a small parser maps properties to
field types. The form uses react-hook-form with `zodResolver`, so validation is the same schema the
server and importer use. Only valid values are committed to the store.
*Pocket:* "One schema drives the defaults, the form fields and the validation."

**10. How do live run updates reach the canvas, and what if events are missed?**
Run saves first, then POSTs `/run`; the server publishes events on the WebSocket topic
`pipeline-run:<id>`. A pure reducer (`reduceRunEvent`) folds them into run state. We subscribe
before starting, and after a reconnect we fetch the latest run state.
*Pocket:* "Subscribe first, start second, and resync from the server after any gap."

**11. How can a keyboard or screen-reader user build a pipeline?**
Palette items are buttons that add a node in the middle of the view. Nodes are focusable (Enter
selects, arrows move, Delete removes), and built-in announcements are translated with
`ariaLabelConfig`. A Connect form uses the same `connect` action and shows the same refusal reasons.
*Pocket:* "Every drag has a button or form twin that calls the same store action."

**12. Why put validation and simulation in a domain package instead of the component?**
The rules are pure functions over plain data, so they run in the canvas, the mock server, the
importer and fast unit tests. The component only maps results to text and colours. It also keeps
React Flow types out of the domain.
*Pocket:* "Rules are pure functions over data; the UI only shows their results."

### Live dashboard

Source: [live-dashboard/README.md](../apps/portal/src/features/live-dashboard/README.md)

**1. A WebSocket sends 500 messages per second. How do you show them in React without freezing the page?**
Never call `setState` once per message. Buffer messages and flush once per animation frame, keep
data in a fixed-size ring buffer, draw fast charts imperatively with `chart.setOption`, and throttle
what people read, like KPI tiles.
*Pocket:* "Buffer, flush once per frame, ring buffer for memory, imperative charts, throttle what humans read."

**2. Why does `setState` per message hurt, if React 18 batches updates automatically?**
Automatic batching merges updates in the same task, but socket messages arrive in separate tasks.
Naive mode uses `flushSync` to make the cost visible: renders per second equal messages per second.
Batching makes the work per frame constant.
*Pocket:* "Batching only helps inside one task; a socket gives you many tasks, so batch yourself."

**3. How do you detect lost messages and recover?**
Every message has a per-topic sequence number; a jump means a loss, and old or repeated numbers are
dropped. On a gap, and after every reconnect, the client asks for a snapshot and the store adopts
the server's totals. `RealtimeClient` checks the sequence; `store.reset` applies the snapshot.
*Pocket:* "Number every message, treat a gap as 'my state is wrong', and resync from a snapshot."

**4. How should a client reconnect?**
With exponential backoff and jitter, so many clients do not reconnect at the same moment. A
heartbeat (ping and pong with a timeout) finds half-open sockets. After reconnecting, re-subscribe,
request a snapshot, and show the state in the UI.
*Pocket:* "Backoff with jitter, heartbeat for half-open sockets, then resubscribe and resync."

**5. Why does the store mutate a ring buffer instead of using immutable updates?**
Copying a 1,000-item buffer per update costs more than the render. The buffers are mutable and
private, and a `version` number changes with each batch. Selectors return fresh copies once per
version, because React compares with `Object.is`.
*Pocket:* "Mutate the hot buffer in place, publish a version, copy only at the edge."

**6. What does `useSyncExternalStore` give you, and what is its most common bug?**
It reads an external mutable source safely with concurrent rendering, without tearing. The common
bug is a `getSnapshot` that returns a new object each call, which causes a render loop. Cache the
snapshot (here, per store version).
*Pocket:* "External stores go through useSyncExternalStore; getSnapshot must return a cached value."

**7. What is LTTB and when would you not use it?**
Largest-Triangle-Three-Buckets reduces a long series to N points while peaks and turns survive. It
keeps the visual shape, not the statistics. For totals you aggregate; when every spike matters you
use min/max per bucket.
*Pocket:* "LTTB keeps the shape with one point per pixel; it is for drawing, not for maths."

**8. Canvas or SVG for charts? What about accessibility?**
SVG makes a DOM node per mark: easy to style but slow with many or frequent points. Canvas is fast
but one opaque image, so it needs a text alternative (here, KPI tiles and a hidden per-channel
list). Live regions must be polite and rare.
*Pocket:* "Canvas for many or fast points, SVG for small interactive charts, and always a text alternative."

**9. What happens to a real-time UI when the tab is hidden?**
Browsers pause `requestAnimationFrame` and slow timers, so buffers need a size limit. A
`visibilitychange` listener puts the store on hold: data keeps flowing in, no subscriber is told.
On return, one version bump redraws everything.
*Pocket:* "Pause drawing in hidden tabs, keep collecting into bounded buffers, catch up in one render."

**10. How do you test reconnect and batching logic?**
Make time and transport injectable. The pipeline takes a `Scheduler`, so tests use fake timers and
check "one store update for 100 messages". The `RealtimeClient` takes a socket factory, so a fake
socket can deliver a gap and close, and the test checks the snapshot request.
*Pocket:* "Inject the clock and the socket; then timing logic is a fast, exact unit test."

**11. Which state goes where on this page?**
The event stream is in a Zustand store, because it changes many times per second. Summary, history
and the event rate setting are server state in TanStack Query. Range, metric and naive mode are URL
state, and derived values are computed in selectors.
*Pocket:* "Stream in Zustand, server data in Query, view settings in the URL, derived values computed."

**12. How do you prove an optimisation worked?**
Measure before and after, in the same environment, with numbers the code produces. The page has a
meter for FPS, long frames, renders per second and store updates. Switch naive mode on at a high
rate and watch the numbers change.
*Pocket:* "No invented numbers: measure the same thing before and after, in the real browser."

### Co-pilot (sentence to segment)

Source: [copilot/README.md](../apps/portal/src/features/copilot/README.md)

**1. How would you stream an LLM answer into a React UI?**
Read the response as a stream and expose it as an async iterator. A hook consumes it with
`for await` and dispatches one action per chunk to a reducer. Announce state changes to screen
readers, not every token. Here the local engine plays the model's part behind the same interface.
*Pocket:* "Async iterator in, reducer actions out, one live announcement per state."

**2. How do you cancel a streaming request, and why do you also need a run id?**
An `AbortController` per request: Stop or a new question calls `abort()` and the loop ends. An old
run may still be between two awaits, so each run has an id and drops chunks when it is no longer
current. The hook also aborts on unmount.
*Pocket:* "Abort stops the work; the run id stops stale results."

**3. Why validate output from your own code?**
The engine may later be a model that invents a field or an operator. The answer is parsed into
`unknown` and must pass `parseSegment` (zod for shape, `validateSegment` for meaning). The "Answer
quality" option sends bad answers on purpose to show the guard refuse them.
*Pocket:* "Generated output is untrusted input; one shared gate for all of it."

**4. Why a reducer state machine instead of several `useState` calls?**
Separate flags can contradict each other. A discriminated union on `status` lists the legal states,
each with only the data it needs. The reducer ignores actions that do not fit, and it is pure, so it
is tested without React.
*Pocket:* "One status field, a union of legal states, a pure reducer."

**5. Rule-based parser or LLM: how do you choose?**
A parser is free, fast, private and deterministic, but it only knows its word lists and must report
what it did not understand. An LLM handles much more phrasing but costs money, adds latency, needs a
server for the key and can hallucinate. With a typed AST and a gate, you can swap later.
*Pocket:* "Parser for predictability, model for coverage; the gate and the interface stay the same."

**6. How does the parser avoid using one word twice?**
Each rule matches with a regular expression, then replaces the match with spaces in a masked copy.
Positions stay the same, so later steps can still compare them. Order matters: "Kuwait City" is
matched before "Kuwait".
*Pocket:* "Match, then mask; positions stay, words are used once."

**7. Why show a diff before applying?**
A generated change is a proposal, and people do not read JSON. Each tree becomes readable lines, and
an LCS diff marks them kept, added or removed, with signs and hidden words, not only colour. In the
editor, accept is one undo step.
*Pocket:* "Show a readable diff, apply as one undo step."

**8. How do you embed one feature's UI inside another without coupling them?**
The co-pilot's `index.ts` exports only a `React.lazy` panel and a `useCopilotAvailable` hook. The
segment editor renders the panel in a Sheet inside `<Suspense>` and decides what accept means with
an `onAccept` callback. Neither feature imports the other's private files.
*Pocket:* "Export a lazy component and a callback contract, not internals."

**9. How do you handle Arabic input in a parser?**
Normalise first: remove diacritics and tatweel, fold letter forms, turn Arabic digits into ASCII,
and use Unicode-aware word edges (`\p{L}`), because `\b` only knows ASCII. Allow common one-letter
prefixes. The notes show the normalised words.
*Pocket:* "Normalise letters and digits, use Unicode word edges, allow prefixes."

**10. How do you keep the screen reader experience good during streaming?**
Do not put streaming text in a live region. Use one `role="status"` line that changes once per state,
and a `role="alert"` box when the guard refuses. The answer box gets `tabIndex=0` so keyboard users
can scroll it.
*Pocket:* "Announce states, not tokens."

### Learn

Source: [learn/README.md](../apps/portal/src/features/learn/README.md)

**1. How does the Learn hub find lessons without a central list?**
Two globs over `./lessons/**/*.lesson.tsx`. An eager glob with a `query` returns only light
metadata (id, track, title, summary, order), which a small Vite plugin (`scripts/lesson-meta-plugin.ts`)
reads from each file at build time. A lazy glob gives one loader per lesson, so each lesson is its own
chunk, loaded by `loadLesson(id)`. The registry checks that each id starts with its track and is
unique, then sorts. A new lesson is a new file; no shared file changes.
*Pocket:* "Files register themselves by convention: light metadata up front, the lesson itself on demand."

**2. Why is the lesson page rendered with `key={lesson.id}`?**
React Router reuses the same page component when only the params change, so the old demo state would
stay. A new key makes React unmount the old subtree and mount a fresh one. This is cleaner than
effects that reset state.
*Pocket:* "Changing the key resets the subtree's state."

**3. How do you store progress, and why `useSyncExternalStore`?**
Progress lives in localStorage. `lib/progress.ts` exposes `subscribe` and a `getSnapshot` that caches
the parsed Set by the raw string. `useSyncExternalStore` gives one consistent value per render, and
the `storage` event keeps tabs in sync.
*Pocket:* "An external store plus useSyncExternalStore gives consistent reads of data outside React."

**4. Why does a crashing demo not break the page?**
Every demo is inside `DemoBoundary`, a class error boundary, so a render error shows a fallback and
the rest of the lesson keeps working. "Restart" changes a key to remount the demo. Event handler
errors are not caught by boundaries, so demos handle them.
*Pocket:* "One boundary per demo keeps a failure local."

**5. How do you keep React Flow out of the Learn bundle?**
Each lesson is its own lazy chunk, so a library imported by one lesson loads only when that lesson
opens. The `react-flow` chunk group keeps the library in one shared file, and the axe lesson imports
axe-core only when "Run axe" is pressed. `LessonPage` reads the lesson with `use()` inside `Suspense`
and prefetches the next and previous lessons. The lesson list went from about 1.5 MB raw to about
48 kB, as measured by the build on the day it changed.
*Pocket:* "One chunk per lesson, heavy libraries load on demand, and the neighbours are prefetched."

**6. Why is search state in the URL, and why `useDeferredValue`?**
`?q=` can be shared, survives reload and works with the back button, with `replace: true` per
letter. The list filters with the deferred value, so the input updates first and the list renders at
lower priority, dimmed while stale.
*Pocket:* "URL for shareable state, deferred value for a responsive input."

**7. How does `RenderCounter` count renders without causing renders?**
It keeps the count in a ref, increments it in a `useLayoutEffect` with no dependency array, and
writes the number straight into a DOM node. So measuring never schedules a render. It counts commits,
not thrown-away renders.
*Pocket:* "Ref plus layout effect plus direct DOM write: measure without re-rendering."

**8. How do the TypeScript lessons prove their claims?**
Each lesson has a `TypeChecks` tuple of `Expect<Equal<A, B>>` assertions and `@ts-expect-error`
lines, so a wrong claim fails `pnpm typecheck`. The demos model the compiler's steps at runtime, and
a unit test checks the model against the real types.
*Pocket:* "Type-level tests turn the lesson text into checked facts."

**9. How is the hub accessible?**
The sidebar is a `nav` with `aria-current`, and focus moves to the lesson heading after navigation.
The quiz uses the disclosure pattern, demo controls are labelled, code blocks are focusable scroll
regions, and the English lesson body has `lang="en"` inside the Arabic page.
*Pocket:* "Landmarks, aria-current, focus on navigation, real buttons and labels."

**10. What would you change for a much bigger course?**
Lessons already load on demand from a build-time index. Next would be: move progress to the server
for signed-in users, lesson text to MDX with translations, and full-text search on a generated
index instead of title and summary only.
*Pocket:* "Lazy lessons are done; next is server-side progress, MDX and real search."

## 3. Cross-cutting questions

**Why feature folders and a manifest?**
Each product lives in its own folder under `apps/portal/src/features/` and exports a `feature`
manifest from its `index.ts`: id, nav label, icon, permission, optional flag and lazy routes. The
registry in `app/features/registry.ts` finds every manifest with `import.meta.glob` and checks that
ids match folders and are unique. So adding a product does not edit any shared file, which is the
open/closed principle. ESLint (`eslint-plugin-boundaries`) stops a feature from importing another
feature's internals.

**Why three state tools?**
Each kind of state has a different job. Redux Toolkit holds app-wide state that is read everywhere
and changes rarely: session, flags, notifications and preferences. Zustand holds fast-changing
interactive state inside one feature, like the pipeline canvas or the live event stream, where fine
selectors stop extra renders. TanStack Query holds server data, because it is a cache with dedupe,
cancel and retry built in; and the URL holds filters and view settings.

**Why MSW instead of a fake API object?**
MSW intercepts real `fetch` calls (and the WebSocket, with `ws.link`), so the app code is the same
code that would talk to a real server. The `HttpClient`, query keys, abort signals and error
handling are all exercised for real. The same handlers run in the browser on GitHub Pages and in
Vitest through the Node server, so tests and the app share one mock. A fake object would skip the
network layer and hide bugs in it.

**How is code splitting done?**
Every feature route is lazy, so a page's code loads only when you open it. In `vite.config.ts`,
Vite 8 bundles with Rolldown, and `codeSplitting.groups` puts React Flow, ECharts and the d3 code
into named chunks that load only with the features that use them. React, React DOM, the scheduler
and Zustand go into their own `react-vendor` chunk with the highest priority; without it, React
landed inside the React Flow chunk and the first page had to download React Flow. A `vendor` group
collects the small shared libraries (Radix, lucide icons, TanStack Query, Redux, zod, i18next,
React Router). Before it, Rolldown made one tiny file per icon and per Radix part, and the first
page loaded 49 files; with it, 9 files, and slightly fewer bytes. The lesson: code splitting is a
balance; too many tiny chunks cost requests. The mock server is also a dynamic import in `main.tsx`.

**How do you stop the bundle from growing?**
`apps/portal/scripts/check-bundle.mjs` reads the built `index.html`, gzips every file the first page
loads, and adds them up. On the last measured build the first load was 9 files, 286.9 kB gzip of
JS and 9.6 kB gzip of CSS, against a budget of 300 kB and 12 kB (run `pnpm size` for today's numbers). It also fails if a heavy chunk (React Flow, ECharts, d3, MSW,
the lesson registry, dagre) appears on the first load. CI runs it after every build.

**How does real-time work?**
One `RealtimeClient` owns one WebSocket for the app, and features subscribe to topics. Every event
has a per-topic sequence number; a gap or a reconnect triggers a snapshot request, and old or
repeated numbers are dropped. Reconnects use exponential backoff with jitter (from 500 ms, capped at
15 s), and a heartbeat closes half-open sockets. The live dashboard batches events and flushes them
once per animation frame into a ring buffer, so React renders at most once per frame.

**How is accessibility tested?**
`apps/portal/e2e/a11y-routes.spec.ts` signs in as an admin and runs an axe scan in Playwright on the
sign-in page and every top-level route, including Learn's topics map. Each flow spec also scans the
pages it walks through and checks keyboard paths. Some component tests run axe in jsdom too, but
jsdom cannot check colour contrast, which is one reason the browser scan matters. axe only finds what
a machine can check, so the keyboard tests cover the rest.

**Why put rules in a separate domain package?**
`packages/domain` is pure TypeScript with no React, and ESLint keeps React and the DOM out of it.
Segment validation, pipeline checks, history, batching and LTTB live there, so the UI, the mock
server and unit tests all use the same functions. For example, `parseSegment` guards both the mock
API and the co-pilot output.

**What would you change for production?**
Point the `HttpClient` at a real API by changing the base URL, and drop the dynamic import of the
mock server. Keep the permission checks on a real server; the UI checks are only for experience.
Move segment counts to the warehouse with `segmentToQuery`, and plug a server-side model into the
`CopilotEngine` interface if we want an AI co-pilot.

## 4. Learn topics map

Open `/learn/topics` in the app. It maps each line of a senior front-end job description to the
screens, files and lessons in Atlas that show it, so you can answer "where have you done X?" with a
screen to open and a file to read. The data is in
[topics-map.ts](../apps/portal/src/features/learn/topics-map.ts), and a test checks that every
listed lesson and file exists. The Learn hub has 74 lessons in 10 tracks, each with a live demo and
practice questions.

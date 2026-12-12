/**
 * WHAT   Study cards for the two Pipelines screens: the list and the React Flow editor.
 * WHY    Omar can revise typed ports, controlled React Flow, autosave with 409 and the live run
 *        from short cards while he clicks, instead of reading the long chapter.
 * TOPIC  React Flow 13 (controlled), Zustand store per editor, optimistic concurrency, WebSocket.
 * HOW    Two `StudyPage` objects. Text is short; every path and file was checked against the code.
 * SEE    docs/walkthrough/05-pipelines.md
 */
import type { StudyPage } from './types.ts';

const FEATURE = 'apps/portal/src/features/pipelines';

export const pages: readonly StudyPage[] = [
  {
    id: 'pipelines-list',
    chapter: 5,
    title: 'Pipelines: list',
    routes: ['/pipelines'],
    summary:
      'A pipeline is a small factory for customer data: sources bring data in, transforms change it, destinations send it out. This page lists your pipelines and creates new ones. The page is light: React Flow is not loaded until you open one.',
    screen: [
      {
        name: 'Title and "New pipeline" button (or "Read only" badge)',
        component: 'PipelineListRoute',
        file: `${FEATURE}/routes/PipelineListRoute.tsx`,
        note: 'The button needs pipelines:write; a marketer sees a badge instead.',
      },
      {
        name: 'Create dialog (name, Starter or Empty canvas)',
        component: 'NewPipelineDialog',
        file: `${FEATURE}/routes/PipelineListRoute.tsx`,
        note: 'Defined in the same file. Opens already filled when the URL has ?segment=.',
      },
      {
        name: 'Cards grid (nodes, connections, version, date)',
        component: 'PipelineListRoute (Card per pipeline)',
        file: `${FEATURE}/routes/PipelineListRoute.tsx`,
        note: 'Skeleton while loading, ErrorState with retry, EmptyState when empty.',
      },
      {
        name: 'Link builder for other features',
        component: 'newPipelineForSegmentPath',
        file: `${FEATURE}/index.ts`,
        note: 'Segments use it to open this dialog with the segment name filled in.',
      },
    ],
    tryIt: [
      {
        id: 'open-list',
        action: 'Open Pipelines in the left nav.',
        notice: 'Three seed cards. One GET /pipelines in the request log. React Flow is not downloaded yet.',
      },
      {
        id: 'read-card',
        action: 'Read one card.',
        notice: 'It shows node count, connection count, version and date, newest first.',
      },
      {
        id: 'open-dialog',
        action: 'Press "New pipeline".',
        notice: 'A dialog asks for a name and a template: Starter template or Empty canvas.',
      },
      {
        id: 'create',
        action: 'Type a name, keep Starter, and create it.',
        notice: 'POST /pipelines returns 201. The app goes straight to the editor, then the list is refreshed.',
      },
      {
        id: 'prefill',
        action: 'Add ?segment=Gold to the URL and reload.',
        notice: 'The create dialog opens with the name already filled in. This is URL state.',
      },
      {
        id: 'marketer',
        action: 'Sign in as Marketer and open Pipelines.',
        notice: 'A "Read only" badge replaces the button. A direct POST would return 403.',
      },
      {
        id: 'open-card',
        action: 'Click a card.',
        notice: 'The URL becomes /pipelines/:id and a separate chunk (React Flow, dagre) loads.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/pipelines',
        when: 'You open the list page.',
        permission: 'pipelines:read',
        sends: 'Nothing.',
        returns: 'Array of summaries {id, name, version, updatedAt, nodeCount, edgeCount}, newest first.',
        cache: "['pipelines','list'], app default staleTime 30 s",
        explain: 'Server data, so TanStack Query owns it. The request is aborted if you leave the page.',
      },
      {
        method: 'POST',
        path: '/pipelines',
        when: 'You submit the New pipeline dialog.',
        permission: 'pipelines:write',
        sends: "{name, template: 'blank' | 'starter', segmentName?}",
        returns: '201 and the full pipeline {id, version: 1, updatedAt, name, nodes, edges}.',
        cache:
          "Response goes to ['pipelines','detail',id] with setQueryData; then ['pipelines','list'] is invalidated.",
        explain:
          'Seeding the detail cache means the editor opens at once, with no second GET. The list is stale now, so it is refreshed.',
      },
    ],
    state: [
      {
        what: 'Pipeline list',
        home: 'tanstack-query',
        why: "Server data: caching, abort and refresh by invalidation. Key ['pipelines','list'].",
      },
      {
        what: '?segment= prefill',
        home: 'url',
        why: 'Other features can link here with the name already filled in.',
      },
      {
        what: 'Create dialog (open, name, template)',
        home: 'local-state',
        why: 'One small form that nothing else needs.',
      },
      {
        what: 'Permissions (pipelines:write)',
        home: 'redux',
        why: 'Session is app-level state; useHasPermission reads it.',
      },
      {
        what: 'Pipelines in the mock database',
        home: 'server',
        why: 'The mock keeps them in a Map saved to localStorage key atlas.mock-pipelines.',
      },
    ],
    flows: [
      {
        title: 'Create a pipeline',
        steps: [
          'Click "New pipeline" (needs pipelines:write).',
          'NewPipelineDialog collects name and template.',
          'POST /pipelines with {name, template, segmentName?}.',
          'Handler returns 201 with the new pipeline at version 1.',
          'setQueryData fills the detail cache; the list key is invalidated.',
          'The router navigates to /pipelines/:id and the editor opens.',
        ],
      },
      {
        title: 'Segment to new pipeline',
        steps: [
          'A segment screen calls newPipelineForSegmentPath(name).',
          'It builds /pipelines?segment=<name>.',
          'The list page reads the search param.',
          'The dialog opens already filled in.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Lazy route manifest (list does not import React Flow)',
        file: `${FEATURE}/index.ts`,
        why: 'Two lazy imports make two chunks, so the list loads fast.',
      },
      {
        name: 'Query key factory + queryOptions',
        file: `${FEATURE}/api.ts`,
        why: 'pipelineKeys gives one place for keys: pipelines > list / detail > run.',
      },
      {
        name: 'Cache seeding with setQueryData',
        file: `${FEATURE}/api.ts`,
        why: 'The POST response already is the pipeline, so no extra GET is needed.',
      },
      {
        name: 'Loading, error and empty states',
        file: `${FEATURE}/routes/PipelineListRoute.tsx`,
        why: 'Skeleton, ErrorState with retry, EmptyState. Aborted requests are not shown as errors.',
      },
    ],
    roles: [
      { role: 'admin', sees: 'pipelines:read and write. New pipeline button and full editing.' },
      { role: 'analyst', sees: 'Same as admin on this page (read and write).' },
      {
        role: 'marketer',
        sees: 'Read only. A "Read only" badge replaces the button. POST /pipelines returns 403.',
      },
      {
        role: 'viewer',
        sees: 'No pipelines:read. No nav link. Typing the URL shows the "No access" page.',
      },
    ],
    tests: [
      {
        action: 'Developer panel: raise the latency to 2000 ms and reload.',
        expect: 'Skeleton cards show until the list arrives.',
      },
      {
        action: 'Add ?fail=500 to the list request, or set Error rate to 100%.',
        expect: 'ErrorState with a retry button. 5xx is retried twice first; 4xx is not retried.',
      },
      {
        action: 'Sign in as Viewer and type /atlas-cdp/pipelines.',
        expect: '"No access" page. A direct GET /pipelines would return 403.',
      },
      {
        action: 'Open /pipelines/nope.',
        expect: '"This pipeline does not exist." with a back button (404, no retry).',
      },
      {
        action: 'Switch language to Arabic.',
        expect: 'Page chrome flips to right-to-left. Not checked by the author.',
      },
      {
        action: 'Go to the list, open a card, press the browser Back button.',
        expect: 'You return to the list.',
      },
    ],
    sayIt: [
      {
        question: 'What is a pipeline in a CDP?',
        answer:
          'A graph. Sources bring data in, transforms clean and join it, destinations send it to tools like email or ads.',
      },
      {
        question: 'Why is the list page fast?',
        answer:
          'The list route and the editor route are separate lazy chunks. React Flow and dagre only load when you open a pipeline.',
      },
      {
        question: 'Why use setQueryData after creating a pipeline?',
        answer:
          'The 201 response is already the full pipeline. I put it in the detail cache so the editor opens without another request, and I invalidate the list.',
      },
      {
        question: 'How do other features open the create dialog?',
        answer:
          'Through a URL: ?segment=<name>. The URL is the contract, and the feature exports a small path builder.',
      },
      {
        question: 'How are roles handled?',
        answer:
          'The nav and the route need pipelines:read. The button needs pipelines:write. The server checks the same permissions, because the client can be bypassed.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/index.ts`,
        why: 'Feature manifest, lazy routes and newPipelineForSegmentPath.',
      },
      {
        path: `${FEATURE}/routes/PipelineListRoute.tsx`,
        why: 'The list, the cards and the create dialog.',
      },
      { path: `${FEATURE}/api.ts`, why: 'Request functions, key factory and zod parsing.' },
      {
        path: 'packages/mock-server/src/pipelines/handlers.ts',
        why: 'The mock GET and POST handlers with permission checks.',
      },
    ],
    walkthrough: 'docs/walkthrough/05-pipelines.md',
  },
  {
    id: 'pipeline-editor',
    chapter: 5,
    title: 'Pipeline editor (React Flow)',
    routes: ['/pipelines/:pipelineId'],
    summary:
      'You draw the data factory as boxes and wires. The app checks the wiring while you draw, saves your draft by itself, and Run plays a fake run whose progress arrives live over a WebSocket (a two-way connection to the server).',
    screen: [
      {
        name: 'Toolbar: name, undo/redo, tidy up, import/export, save badge, Run',
        component: 'EditorToolbar',
        file: `${FEATURE}/components/EditorToolbar.tsx`,
        note: 'role="toolbar". Marketer sees only Back, name, "Read only" and Export.',
      },
      {
        name: 'Palette (15 node kinds)',
        component: 'NodePalette',
        file: `${FEATURE}/components/NodePalette.tsx`,
        note: 'Real buttons that can also be dragged. Built from NODE_KIND_SPECS.',
      },
      {
        name: 'Canvas',
        component: 'PipelineCanvas',
        file: `${FEATURE}/components/PipelineCanvas.tsx`,
        note: 'The controlled <ReactFlow>. nodeTypes sits at module scope. Red banner on a refused wire.',
      },
      {
        name: 'Side panel: Selection tab (settings form, Connect form)',
        component: 'ConfigPanel',
        file: `${FEATURE}/components/ConfigPanel.tsx`,
        note: 'Form is generated from the zod schema by SchemaForm. KeyboardConnect is the no-mouse wiring path.',
      },
      {
        name: 'Side panel: Problems tab',
        component: 'ValidationPanel',
        file: `${FEATURE}/components/ValidationPanel.tsx`,
        note: 'Errors and warnings, each with a "show on canvas" button.',
      },
      {
        name: 'Side panel: Run tab',
        component: 'RunPanel',
        file: `${FEATURE}/components/RunPanel.tsx`,
        note: 'Status, rows delivered and rows in/out per node.',
      },
      {
        name: '"Someone else saved this pipeline" dialog',
        component: 'ConflictDialog',
        file: `${FEATURE}/components/ConflictDialog.tsx`,
        note: 'The 409 flow. Cannot be closed with Escape: you must choose.',
      },
    ],
    tryIt: [
      {
        id: 'open-seed',
        action: 'Open "Website to UAE segment" from the list (admin or analyst).',
        notice:
          'GET /pipelines/pip_seed1 and GET .../run (null). Four boxes wired left to right. Hover a dot: it names its type (events, records, profiles).',
      },
      {
        id: 'run',
        action: 'Open the Run tab and press Run in the toolbar.',
        notice:
          'POST .../run answers 202. Each box gets a spinner, then a tick with rows in/out. In DevTools see the WS frames.',
      },
      {
        id: 'edit-autosave',
        action: 'Click the Filter box and type in its value field.',
        notice:
          'Badge says "Unsaved changes", then "Saved" about 1.5 s after you stop. One PUT /pipelines/:id with baseVersion.',
      },
      {
        id: 'add-node',
        action: 'Press "Add Filter" in the palette.',
        notice:
          'An unconnected box appears. The toolbar says to fix errors, Run is disabled, the Problems tab lists them.',
      },
      {
        id: 'tidy-undo',
        action: 'Open "Tidy up", pick dagre, then press Ctrl+Z once.',
        notice: 'The view re-fits with a 10% margin. One undo puts every box back.',
      },
      {
        id: 'drag-undo',
        action: 'Drag a box far, then press Ctrl+Z once.',
        notice: 'The whole drag is one undo step. The Undo label said "Undo: move".',
      },
      {
        id: 'bad-connect',
        action: 'Use the Connect form: CRM file to Aggregate window.',
        notice: 'Red banner: "Connection refused: This input accepts events, not records."',
      },
      {
        id: 'conflict',
        action: 'More actions, "Simulate a teammate\'s edit", then change anything.',
        notice: 'After about 1.5 s the PUT returns 409 and the conflict dialog opens. Choose "Load the newer version".',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/pipelines/:id',
        when: 'The editor opens. Also once from the conflict dialog (either choice).',
        permission: 'pipelines:read',
        sends: 'Nothing.',
        returns:
          'The pipeline: nodes {id, kind, label, position, config}, edges {id, source, sourcePort, target, targetPort}. 404 if unknown.',
        cache: "['pipelines','detail',id], staleTime Infinity, no refetch on focus",
        explain:
          'It only seeds the editor. A refetch must never overwrite unsaved work, so it is never stale. The conflict dialog calls it with http.get directly, not cached.',
      },
      {
        method: 'GET',
        path: '/pipelines/:id/run',
        when: 'The editor opens, and after every WebSocket snapshot.',
        permission: 'pipelines:read',
        sends: 'Nothing.',
        returns: 'The latest RunState, or null if there was no run.',
        cache: "['pipelines','detail',id,'run'], staleTime 0",
        explain:
          'This repairs the run view after a gap or reconnect, because the mock snapshot for this topic carries no data.',
      },
      {
        method: 'PUT',
        path: '/pipelines/:id',
        when: 'You stop editing for 1.5 s (autosave), or press Save, or press Run with a dirty draft.',
        permission: 'pipelines:write',
        sends: '{name, nodes, edges, baseVersion}',
        returns: '200 and the pipeline with version + 1, or 409 {code: "version_conflict", message}.',
        cache: "On success setQueryData(detail) and invalidate ['pipelines','list'].",
        explain:
          'baseVersion is the version your draft started from. The server compares it: if someone saved first, you get 409 and choose. The server checks body shape only; graph rules are checked on Run.',
      },
      {
        method: 'POST',
        path: '/pipelines/:id/run',
        when: 'You press Run (after the draft is saved).',
        permission: 'pipelines:write',
        sends: 'Nothing.',
        returns:
          "202 {runId, pipelineId, topic: 'pipeline-run:<id>'}. Errors: 403 flag_off, 404, 422 invalid_pipeline, 409 run_in_progress.",
        cache: 'Plain useMutation, no cache.',
        explain:
          '202 Accepted means "started, watch the topic". It runs the SAVED version, so start() saves first. The server re-runs validatePipeline.',
      },
      {
        method: 'POST',
        path: '/pipelines/:id/simulate-edit',
        when: 'More actions, "Simulate a teammate\'s edit".',
        permission: 'pipelines:write',
        sends: 'Nothing.',
        returns: 'The pipeline with version + 1 and the name ending " (edited by Layla)".',
        cache: 'None.',
        explain: 'A demo of a second editor. Your next save carries an old baseVersion, so it gets the 409.',
      },
      {
        method: 'WS',
        path: '/ws/events',
        when: 'The socket opens after sign-in, closes, or reconnects.',
        permission: null,
        sends: 'Nothing: this is the connection itself.',
        returns: 'The server sends welcome after it opens.',
        cache: 'RealtimeClient is an external store; status is read with useSyncExternalStore.',
        explain:
          'One shared socket for the whole app, mocked by MSW. Messages for the pipeline-run topic are sent over it.',
      },
      {
        method: 'WS',
        path: 'welcome',
        when: 'The shared socket opens (/ws/events).',
        permission: null,
        sends: 'Nothing (server to browser).',
        returns: '{type: "welcome", connectionId}',
        cache: 'Not cached. The socket is an external store, not React state.',
        explain:
          'One socket for the whole app. MSW fakes it, so Playwright cannot see it; the walkthrough wrapped window.WebSocket to log frames.',
      },
      {
        method: 'WS',
        path: 'subscribe',
        when: 'The editor opens (before any Run click).',
        permission: null,
        sends: '{type: "subscribe", topics: ["pipeline-run:<id>"]}',
        returns: 'Nothing directly. Events for that topic start to arrive.',
        cache: 'Subscription kept by useRealtimeTopic inside usePipelineRun.',
        explain:
          'Subscribe first, then start the job, so no early event is missed. In dev you see it twice (effects run twice).',
      },
      {
        method: 'WS',
        path: 'snapshot',
        when: 'Right after subscribe, and when a seq gap is detected.',
        permission: null,
        sends: '{type: "snapshot", topic}',
        returns: '{type: "snapshot", topic, seq: 0, data: null} (the mock has no snapshot data here).',
        cache: 'Each snapshot triggers GET /pipelines/:id/run.',
        explain: 'A snapshot is "send me the full state now". For runs we repair by calling GET /run.',
      },
      {
        method: 'WS',
        path: 'pipeline-run:<id>',
        when: 'During a run. The topic is pipeline-run:<pipelineId>.',
        permission: null,
        sends: 'Nothing (server to browser).',
        returns:
          '{type: "event", topic, seq, sentAt, payload}. Payload types: run-started, node-started, node-finished (rowsIn, rowsOut, durationMs), run-finished (rowsDelivered).',
        cache: 'Folded into the Zustand store run slice by reduceRunEvent.',
        explain:
          'Each payload is parsed with RunEventSchema.safeParse (bad ones are dropped). The same pure reducer runs in the mock runner and in the client.',
      },
    ],
    state: [
      {
        what: 'Open pipeline id',
        home: 'url',
        why: ':pipelineId in the path gives deep links and a working Back button.',
      },
      {
        what: 'Saved pipeline (first load)',
        home: 'tanstack-query',
        why: 'staleTime Infinity: it seeds the editor and must not overwrite unsaved work.',
      },
      {
        what: 'The draft: nodes, edges, name',
        home: 'zustand',
        why: 'Changes up to 60 times a second while dragging; many components read small slices. One store per open pipeline, passed by context.',
      },
      {
        what: 'Undo/redo stack',
        home: 'zustand',
        why: 'The stack lives in the store closure (createHistory), not in state. Only flags like canUndo are state.',
      },
      {
        what: 'revision, savedRevision, version, conflict',
        home: 'zustand',
        why: 'Autosave and the save badge read them.',
      },
      {
        what: 'Latest run',
        home: 'zustand',
        why: 'Filled by WebSocket events and GET /run. Nodes and the Run tab are two views of one slice.',
      },
      {
        what: 'Validation result',
        home: 'derived',
        why: 'Not stored. Derived with useMemo from the graph structure and shared by ValidationContext.',
      },
      {
        what: 'Settings form values',
        home: 'local-state',
        why: 'react-hook-form inside SchemaForm; only valid values are committed to the store, so typing does not re-render the editor.',
      },
      {
        what: 'Live socket connection',
        home: 'external-store',
        why: 'RealtimeClient lives outside React and is read through useRealtimeTopic.',
      },
      {
        what: 'Pipelines on the server',
        home: 'server',
        why: 'The mock keeps them in localStorage key atlas.mock-pipelines, with a version for compare-and-set.',
      },
    ],
    flows: [
      {
        title: 'Edit, undo, autosave',
        steps: [
          'You drag a node: React Flow calls onNodesChange with a NodeChangeset.',
          'Store applies drag frames at once with new NodeChangeset(changes).applyTo(nodes).',
          'On drop (dragging: false) ONE command goes through run() and revision goes up by 1.',
          'useAutosave restarts a 1500 ms timer on each revision change.',
          'saveNow() reads store.getState() and sends PUT with baseVersion.',
          'Success: markSaved(version). If you kept editing, the badge stays "Unsaved" and it saves again.',
          'Conflict (409): the dialog opens. "Load newer" replaces the draft; "Keep mine" rebases and saves.',
        ],
      },
      {
        title: 'Draw a connection',
        steps: [
          'You drag from an output dot to an input dot.',
          'React Flow calls isValidConnection, which calls the pure checkConnection from the domain package.',
          'Checks in order: same node, unknown node, unknown port, type mismatch, duplicate, input already used, cycle.',
          'Valid: onConnect adds an edge as one undo step.',
          'Invalid: onConnectEnd calls explainConnection and the reason goes to lastRejection.',
          'The red banner shows the reason and the live region announces it.',
        ],
      },
      {
        title: 'Run and live progress',
        steps: [
          'Press Run: start() calls saveNow() first.',
          'POST /pipelines/:id/run checks flag, validates, answers 202 with a topic.',
          'The mock runner.ts plans the run and emits events on timers.',
          'Each event goes through publish() on pipeline-run:<id> with a seq number.',
          'Client parses the payload with RunEventSchema and calls reduceRunEvent into the store.',
          'Each PipelineNode reads only its own run status, so only changed nodes re-render.',
          'A seq gap triggers a snapshot, and usePipelineRun answers with GET /run.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Controlled React Flow 13 with NodeChangeset.applyTo',
        file: `${FEATURE}/store.ts`,
        why: 'The store is the single copy of nodes and edges, so undo, autosave and validation agree.',
      },
      {
        name: 'nodeTypes and edgeTypes at module scope',
        file: `${FEATURE}/components/PipelineCanvas.tsx`,
        why: 'A new object each render would remount every node.',
      },
      {
        name: 'Typed ports and checkConnection with a reason',
        file: 'packages/domain/src/pipelines/validate.ts',
        why: 'isValidConnection must return a boolean, so a pure function returns a Result with a reason code. The server uses the same code.',
      },
      {
        name: 'Cycle detection (wouldCreateCycle)',
        file: 'packages/domain/src/pipelines/validate.ts',
        why: 'A new edge A to B makes a loop if A is already reachable from B.',
      },
      {
        name: 'Command pattern with coalescing',
        file: `${FEATURE}/model/commands.ts`,
        why: 'Each edit has apply and revert. Same coalesceKey within 500 ms merges (arrow keys, typing).',
      },
      {
        name: 'Strategy + Adapter: dagre behind LayoutStrategy',
        file: `${FEATURE}/layout/dagre-strategy.ts`,
        why: 'The "Tidy up" menu works with any strategy. Pitfall: dagre returns centres, React Flow wants the top-left corner.',
      },
      {
        name: 'fitView padding as a string',
        file: `${FEATURE}/model/fit-view.ts`,
        why: "In React Flow 12.5+ a bare number is pixels, so 0.2 meant 0 px. '10%' is correct.",
      },
      {
        name: 'Schema-generated settings form',
        file: `${FEATURE}/model/schema-fields.ts`,
        why: 'z.toJSONSchema turns a node kind schema into form fields, so adding a setting is one line.',
      },
      {
        name: 'Optimistic concurrency (baseVersion and 409)',
        file: `${FEATURE}/hooks/useAutosave.ts`,
        why: 'No silent merge: the user picks mine or theirs.',
      },
      {
        name: 'Subscribe first, start the job, resync after a gap',
        file: `${FEATURE}/hooks/usePipelineRun.ts`,
        why: 'No early event is missed, and a lost message is repaired with GET /run.',
      },
      {
        name: 'Keyboard path for every pointer action',
        file: `${FEATURE}/components/KeyboardConnect.tsx`,
        why: 'Connect form, palette buttons, arrow keys, Delete and shortcuts work without a mouse.',
      },
    ],
    roles: [
      {
        role: 'admin',
        sees: 'Read and write: edit, autosave, Run, import, teammate-edit demo. Can switch the pipeline-run flag in the Developer panel.',
      },
      { role: 'analyst', sees: 'Same as admin here: PUT 200, Run 202 and live events all work.' },
      {
        role: 'marketer',
        sees: 'Read-only canvas: only Back, name (disabled), "Read only" badge and Export. No palette, undo, save or Run. POST run returns 403.',
      },
      {
        role: 'viewer',
        sees: 'No pipelines:read. No nav link; the URL shows "No access". All calls return 403.',
      },
    ],
    tests: [
      {
        action: 'Developer panel: raise latency, then press Run while a save is in flight.',
        expect: 'Badge stays on "Saving..." longer. start() awaits saveNow() before it posts.',
      },
      {
        action: 'Set Error rate to 100% (or ?fail=500) and edit, then press Run.',
        expect: 'Badge "Save failed". Toast "The run could not start." (not tried by the author).',
      },
      {
        action: 'Set "Dropped live events" above 0 and press Run, or drop the live connection mid-run.',
        expect: 'A seq gap causes a snapshot, then GET /run repairs the node states.',
      },
      {
        action: 'More actions, simulate teammate edit, then edit. Press Escape on the dialog.',
        expect: 'The dialog stays open. "Load newer" gives badge "Saved" and replaces the draft.',
      },
      {
        action: 'Open "Orders stream (needs work)".',
        expect: 'Problems tab shows 3 errors and Run is disabled with a reason. Connect the nodes and they go away.',
      },
      {
        action: 'Keyboard only: Tab to a palette button, Enter; Tab to a node, arrows to move, Delete, Ctrl+Z.',
        expect: 'Every action works. Focus returns to the canvas after a delete so Ctrl+Z still works.',
      },
      {
        action: 'Reload on /pipelines/pip_seed1, and open /pipelines/nope.',
        expect: 'Saved draft returns (edits under 1.5 s are lost). Unknown id shows "This pipeline does not exist."',
      },
    ],
    sayIt: [
      {
        question: 'How did you build the pipeline editor?',
        answer:
          'React Flow in controlled mode. Nodes and edges live in a Zustand store, React Flow sends changes, and I decide which to apply. In version 13 the changes are a changeset that applies itself with applyTo. That gives one source of truth for undo, autosave and validation.',
      },
      {
        question: 'A drag fires about 60 events a second. How do you handle undo?',
        answer:
          'I apply every frame so the drag feels live, but record one undo command when the drag ends. Quick arrow-key presses merge with a coalesce key. Deletes go through onDelete, so nodes and edges are one step.',
      },
      {
        question: 'How do you stop invalid connections?',
        answer:
          'isValidConnection must return a boolean, so I call a pure domain function, checkConnection, that returns a reason. React Flow uses the yes or no. On a refused drop I run the same check again and show the reason. The server runs the same rules before a run.',
      },
      {
        question: 'How does autosave avoid overwriting a teammate?',
        answer:
          'It is a debounced effect on a revision counter. Every save sends baseVersion. If someone saved first, the server answers 409 and the user picks mine or theirs. We never merge silently.',
      },
      {
        question: 'How does the live run work?',
        answer:
          'Run answers 202 with a topic. The client already subscribed, and events arrive on pipeline-run:<id>. A pure reducer, shared by the mock and the client, folds each event into a run state. A seq gap triggers a resync from GET /run.',
      },
      {
        question: 'How is the settings form built?',
        answer:
          'It is generated from the zod schema of each node kind with z.toJSONSchema. Adding a setting is one line in the catalogue; the form and the validation follow.',
      },
      {
        question: 'Why does Run save first?',
        answer:
          'The server runs the saved version, not your screen. So start() awaits saveNow(); if the save fails, the run does not start.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/store.ts`,
        why: 'The controlled-flow store: onNodesChange, history, copy/paste, layout, conflict and run state. Read the header first.',
      },
      {
        path: `${FEATURE}/components/PipelineCanvas.tsx`,
        why: 'Where React Flow meets the store: module-scope nodeTypes, isValidConnection, onConnectEnd.',
      },
      {
        path: 'packages/domain/src/pipelines/validate.ts',
        why: 'checkConnection and validatePipeline: the rules as pure functions.',
      },
      {
        path: `${FEATURE}/hooks/useAutosave.ts`,
        why: 'Debounced save, baseVersion and the 409 conflict.',
      },
      {
        path: `${FEATURE}/hooks/usePipelineRun.ts`,
        why: 'Subscribe, POST run, fold events with reduceRunEvent, resync after a gap.',
      },
    ],
    walkthrough: 'docs/walkthrough/05-pipelines.md',
  },
];

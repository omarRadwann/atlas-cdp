/**
 * WHAT   Study cards for the Identity graph: "One person" and "Large sample".
 * WHY    The identity graph is the most interview-rich screen: graphs, undo, canvas, workers.
 * TOPIC  Identity resolution; Strategy pattern; command pattern; canvas performance; Web Workers.
 * HOW    Each object below is one `StudyPage`; the registry picks it by route.
 * SEE    docs/walkthrough/03-identity-graph.md (the long form of the same content)
 */
import type { StudyPage } from './types.ts';

const FEATURE = 'apps/portal/src/features/identity-graph';

export const pages: readonly StudyPage[] = [
  {
    id: 'identity-person',
    chapter: 3,
    title: 'Identity graph: one person',
    routes: ['/identity', '/identity/:customerId'],
    summary:
      'One human can show up as many emails, phones, devices and cookies. Identity resolution decides which ones belong together. This page draws one person and their linked identifiers as a graph, so a data steward can merge or split profiles.',
    screen: [
      {
        name: 'Tabs: One person / Large sample',
        component: 'IdentityLayout',
        file: `${FEATURE}/routes/IdentityLayout.tsx`,
        note: 'Shared frame. The Large sample tab hides when the identity-canvas flag is off.',
      },
      {
        name: 'Customer id picker (/identity)',
        component: 'IdentityIndexRoute',
        file: `${FEATURE}/routes/IdentityIndexRoute.tsx`,
        note: 'One uncontrolled input, regex ^cus_\\d{6}$, no request when invalid.',
      },
      {
        name: 'Toolbar: hops, layout, renderer, undo/redo',
        component: 'NeighbourhoodRoute',
        file: `${FEATURE}/routes/NeighbourhoodRoute.tsx`,
        note: 'The composer: URL state, query, store, layout and renderer all meet here.',
      },
      {
        name: 'Node search',
        component: 'NodeSearch',
        file: `${FEATURE}/components/NodeSearch.tsx`,
        note: 'Own ARIA combobox, ranked, at most 8 results.',
      },
      {
        name: 'Graph stage',
        component: 'RendererStage',
        file: `${FEATURE}/components/RendererStage.tsx`,
        note: 'Renders the chosen renderer (React Flow or Canvas) inside a local Suspense.',
      },
      {
        name: 'React Flow graph',
        component: 'FlowRenderer',
        file: `${FEATURE}/renderers/flow/FlowRenderer.tsx`,
        note: 'Real DOM cards, MiniMap and zoom controls. Good for hundreds of nodes.',
      },
      {
        name: 'Details panel (right)',
        component: 'DetailsPanel',
        file: `${FEATURE}/components/DetailsPanel.tsx`,
        note: 'Facts, links sorted by confidence, and Expand / Merge / Split buttons.',
      },
      {
        name: 'Legend',
        component: 'Legend',
        file: `${FEATURE}/components/Legend.tsx`,
        note: 'Node shapes and colours, strong versus weak (dashed) links.',
      },
      {
        name: 'Merge dialog',
        component: 'MergeDialog',
        file: `${FEATURE}/components/MergeDialog.tsx`,
        note: 'SplitDialog sits beside it: a checkbox list of the identifiers to move.',
      },
    ],
    tryIt: [
      {
        id: 'bad-id',
        action: 'On /identity type "abc" and press Open graph.',
        notice: 'An inline error shows and no request is sent. The regex check runs in the form.',
      },
      {
        id: 'open-person',
        action: 'Type cus_000001 and submit.',
        notice:
          'The URL becomes /identity/cus_000001. One GET /identity/:customerId?depth=4 appears. About 16 nodes show.',
      },
      {
        id: 'select-node',
        action: 'Click a person card, for example Priya Hughes.',
        notice:
          'The URL gets ?node=... and the panel lists her links with confidence and source. No history entry is added (replace).',
      },
      {
        id: 'expand',
        action: 'Press Expand, then press Expand again.',
        notice:
          'The first click sends GET /identity/node/:id/neighbors. The second sends nothing: it comes from the cache (60 s).',
      },
      {
        id: 'merge',
        action: 'Press Merge…, then Merge in the dialog (as Admin).',
        notice:
          'POST /identity/merge goes out, a toast shows, nodes drop by one, and the Undo tooltip names the merge.',
      },
      {
        id: 'undo-redo',
        action: 'Press Ctrl+Z, then Ctrl+Shift+Z.',
        notice:
          'Undo sends POST /identity/split and the person returns. Redo sends a merge again. The screen changes first.',
      },
      {
        id: 'depth-layout',
        action: 'Change 4 hops to 2 hops, then switch Force / Radial / Layered.',
        notice: 'Depth sends a new request (depth is in the query key). Layout only changes the URL; no request.',
      },
      {
        id: 'keyboard-rtl',
        action: 'Focus a card, press Space, arrows, Enter, Escape. Then press the Arabic language button.',
        notice:
          'Arrows jump to the nearest card. In Arabic the page flips to RTL and the layered layout puts the root on the right.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/identity/:customerId',
        when: 'You open /identity/cus_000001 or change the hops.',
        permission: 'identity:read',
        sends: 'customerId in the path; query ?depth= (default 4, 1 to 6).',
        returns: '{ rootId, depth, truncated, graph: { nodes, edges } }',
        cache: "['identity-graph','neighbourhood',{customerId,depth}], staleTime Infinity, no refetch on focus",
        explain:
          'The data is copied into an editable store. A background refetch would wipe the working copy and the undo history, so it never refetches by itself.',
      },
      {
        method: 'GET',
        path: '/identity/node/:id/neighbors',
        when: 'You press Expand on a node.',
        permission: 'identity:read',
        sends: 'The node id in the path.',
        returns: '{ nodeId, graph } with the node, its direct neighbours and edges.',
        cache: "['identity-graph','neighbors',nodeId], staleTime 60 s",
        explain: 'A second Expand within a minute is answered from the cache, so no request is sent.',
      },
      {
        method: 'POST',
        path: '/identity/merge',
        when: 'You confirm Merge, or redo a merge, or undo a split.',
        permission: 'identity:write',
        sends: '{ keepId, mergeId }',
        returns: '{ patch, moved: [ids], shared: [ids] }',
        cache: "Mutation (no key). Then invalidateQueries(['identity-graph'], { refetchType: 'none' }).",
        explain:
          'Merge is pessimistic: the screen waits for the server patch because the server may refuse. Redo and undo-of-split are optimistic with rollback.',
      },
      {
        method: 'POST',
        path: '/identity/split',
        when: 'You confirm Split, or undo a merge.',
        permission: 'identity:write',
        sends: '{ personId, move: [ids], keepShared?, target? }',
        returns: '{ patch, target: PersonNode }',
        cache: 'Mutation, then the cache is marked stale without refetching.',
        explain:
          'Undoing a merge is a split with the same person id as target, so the same Omar comes back. A failed undo rolls the screen back with a toast.',
      },
    ],
    state: [
      { what: 'Customer id', home: 'url', why: 'The path /identity/:customerId makes deep links and reload work.' },
      {
        what: 'Depth, layout, renderer, selected node',
        home: 'url',
        why: 'Search params with replace: shareable link, and selection does not fill the back button.',
      },
      {
        what: 'Server copy of the neighbourhood',
        home: 'tanstack-query',
        why: 'Caching, loading and error states, and abort when you leave.',
      },
      {
        what: 'Editable working copy plus undo/redo history',
        home: 'zustand',
        why: 'It changes in many ways (expand, merge, split, undo) and selectors keep re-renders small.',
      },
      {
        what: 'Node positions for small graphs',
        home: 'local-state',
        why: 'useLayoutPositions keeps old positions when the graph grows, so the screen does not reshuffle.',
      },
      { what: 'Open dialog (merge or split)', home: 'local-state', why: 'Pure UI state of one route.' },
      { what: 'Toasts', home: 'redux', why: 'Shared across the whole app.' },
      {
        what: 'Permissions and flags (identity:write, pii:read, identity-canvas)',
        home: 'redux',
        why: 'App-wide session and flags slices, read by useHasPermission and useFlag.',
      },
    ],
    flows: [
      {
        title: 'Open a person',
        steps: [
          'The route /identity/:customerId lazy-loads NeighbourhoodRoute.',
          'It reads depth, layout, renderer and node from the URL; unknown values fall back to defaults.',
          'useQuery sends GET /identity/cus_000001?depth=4 and zod parses the answer.',
          'The mock handler walks the graph with BFS (max 200 nodes) and masks PII without pii:read.',
          'An effect calls load() on the Zustand store; load is idempotent, so Strict Mode is safe.',
          'fromIdentityGraph builds an index-based RenderGraph; useLayoutPositions returns a Float32Array.',
          'RendererStage draws the chosen renderer with the same props.',
        ],
      },
      {
        title: 'Merge, undo, redo',
        steps: [
          'You press Merge… and confirm in MergeDialog.',
          'useIdentityActions sends POST /identity/merge and waits (pessimistic).',
          'The server returns an invertible patch plus moved and shared ids.',
          'mergeCommand builds a command with apply, revert and the server call for each direction.',
          'The store commits it to the history; a toast shows and queries are marked stale.',
          'Ctrl+Z reverts the screen at once and sends a split with the same person id.',
          'If that call fails, store.rollback restores the graph and a toast says so.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Renderer Strategy and registry',
        file: `${FEATURE}/renderers/registry.ts`,
        why: 'Both renderers take the same props, so the page swaps them with one URL value.',
      },
      {
        name: 'Layout Strategy (force, radial, layered)',
        file: `${FEATURE}/layout/registry.ts`,
        why: 'Each layout is one file with one method; adding a layout is one registry line.',
      },
      {
        name: 'Command pattern with server effects as data',
        file: `${FEATURE}/commands.ts`,
        why: 'The command never calls fetch, so undo and redo stay testable.',
      },
      {
        name: 'Zustand store for the editable copy',
        file: `${FEATURE}/store.ts`,
        why: 'Server state stays in TanStack Query; the editable copy and history live here.',
      },
      {
        name: 'Roving tabindex and spatial arrow keys',
        file: `${FEATURE}/model/keyboard-nav.ts`,
        why: 'One tab stop for the whole graph; arrows pick the nearest node in a 90 degree cone.',
      },
      {
        name: 'Optimistic undo, pessimistic merge',
        file: `${FEATURE}/hooks/useIdentityActions.ts`,
        why: 'Merge may be refused, so wait. Undo reverses a known good change, so it is instant with rollback.',
      },
    ],
    roles: [
      {
        role: 'admin',
        sees: 'Everything: real emails and phones, Merge… and Split… buttons, and the identity-canvas flag toggle.',
      },
      {
        role: 'marketer',
        sees: 'Can read the graph but emails and phones are masked. Only Expand shows. Merge and split calls return 403.',
      },
      {
        role: 'analyst',
        sees: 'Reads the graph with real emails and phones (pii:read). No write: only Expand and a read-only note.',
      },
      {
        role: 'viewer',
        sees: 'No identity:read. The nav item is hidden, and a direct URL shows "No access" with no request.',
      },
    ],
    tests: [
      {
        action: 'Developer panel: raise latency, open a person, then leave before it loads.',
        expect: 'Skeleton shows (aria-busy). The request is aborted and no error text appears.',
      },
      {
        action: 'Developer panel: error rate 100, open a person.',
        expect: 'Error state with a Retry button.',
      },
      {
        action: 'Open a person, set error rate 100, press Merge.',
        expect: 'Toast "The merge failed" and the graph does not change.',
      },
      {
        action: 'Merge, then set error rate 100 and press Undo.',
        expect: 'The graph reverts, then rolls back with the toast "Undo failed and was rolled back".',
      },
      {
        action: 'Open /identity/cus_999999.',
        expect: '"No customer with this id." (404 not_found).',
      },
      {
        action:
          'Paste /identity/cus_000001?node=idn_person_050001&layout=radial&renderer=canvas&depth=2 into a new tab.',
        expect: 'The same view opens with that node selected (deep link).',
      },
      {
        action: 'Switch to Arabic and open ?layout=dagre.',
        expect: 'The page is RTL and the layered root sits on the right. The graph box itself stays LTR.',
      },
    ],
    sayIt: [
      {
        question: 'What is identity resolution?',
        answer:
          'A CDP gets many identifiers for one human: emails, phones, devices, cookies. Identity resolution decides which belong together. I model it as a graph of people and identifiers, with a confidence and a source on every link. Merge and split just move edges.',
      },
      {
        question: 'DOM or canvas for a graph?',
        answer:
          'React Flow gives real elements, focus and screen reader names, but each node costs layout, so it suits hundreds. Canvas is one element so thousands are cheap, but I must build hit testing and keyboard access myself. Both sit behind one props contract.',
      },
      {
        question: 'How does undo work with a server?',
        answer:
          'The server answers a merge with an invertible patch. A command holds the patch and the server call for each direction, so undo is a split that re-creates the same person id. Merge is pessimistic; undo is optimistic and rolls back on failure.',
      },
      {
        question: 'Why Strategy for layouts and renderers?',
        answer:
          'They have different code but the same contract. The page picks by id from the URL, and a new layout is one file and one registry line. That is open for extension, closed for change.',
      },
      {
        question: 'Why is the neighbourhood query staleTime Infinity?',
        answer:
          'The data is copied into an editable store. A background refetch would replace the working copy and wipe the undo history. After a change I only mark the cache stale, so the next visit refetches.',
      },
      {
        question: 'How do you handle RTL in a drawing?',
        answer:
          'A graph is a picture in world coordinates, so I keep the graph area LTR. Layouts with a reading direction mirror themselves instead: layered uses RL and radial reverses the angle. Toolbar and panels follow the page direction.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/routes/NeighbourhoodRoute.tsx`,
        why: 'The composer: URL state, query, store, layout, renderer and dialogs.',
      },
      {
        path: `${FEATURE}/store.ts`,
        why: 'Working copy and history; read it next to commands.ts.',
      },
      {
        path: `${FEATURE}/commands.ts`,
        why: 'Merge and split commands with a server effect per direction.',
      },
      {
        path: `${FEATURE}/renderers/registry.ts`,
        why: 'The renderer Strategy; then layout/registry.ts for layouts.',
      },
      {
        path: 'packages/mock-server/src/identity-graph/handlers.ts',
        why: 'The identity endpoints and their permission checks.',
      },
    ],
    walkthrough: 'docs/walkthrough/03-identity-graph.md',
  },
  {
    id: 'identity-sample',
    chapter: 3,
    title: 'Identity graph: large sample (5,000 nodes)',
    routes: ['/identity/sample'],
    summary:
      'This page compares a DOM renderer (React Flow) with a canvas renderer on about 5,000 nodes. The force layout runs in a Web Worker so the page stays responsive. A perf panel shows FPS, nodes drawn and which thread does the layout.',
    screen: [
      {
        name: 'Toolbar: search, size, renderer, switches',
        component: 'SampleRoute',
        file: `${FEATURE}/routes/SampleRoute.tsx`,
        note: 'Size 500 to 5,000, renderer toggle, "Draw only what is on screen", "Show performance", Stop layout.',
      },
      {
        name: 'Layout status line',
        component: 'SampleRoute',
        file: `${FEATURE}/routes/SampleRoute.tsx`,
        note: '"Layout running, step N" then "finished after N steps". React Flow shows at most 2,000 nodes.',
      },
      {
        name: 'Canvas graph',
        component: 'CanvasRenderer',
        file: `${FEATURE}/renderers/canvas/CanvasRenderer.tsx`,
        note: 'One canvas: camera in a ref, quadtree hit testing, culling, level of detail, keyboard help.',
      },
      {
        name: 'Perf panel (over the stage)',
        component: 'PerfPanel',
        file: `${FEATURE}/components/PerfPanel.tsx`,
        note: 'FPS, nodes and links drawn, draw ms, and "Layout runs in: Web Worker".',
      },
      {
        name: 'Details panel',
        component: 'DetailsPanel',
        file: `${FEATURE}/components/DetailsPanel.tsx`,
        note: 'Same component as the one-person page, but no merge or split here.',
      },
    ],
    tryIt: [
      {
        id: 'open-sample',
        action: 'Open the Large sample tab.',
        notice: 'One GET /identity/sample?size=5000 (about 4,998 nodes). The canvas draws and the status counts steps.',
      },
      {
        id: 'watch-layout',
        action: 'Watch "Layout running, step N" and try to pan the canvas.',
        notice: 'The page stays responsive because the force layout runs in a Web Worker. It ends near 300 steps.',
      },
      {
        id: 'perf-panel',
        action: 'Turn on "Show performance".',
        notice: 'FPS, nodes drawn, links drawn and "Layout runs in: Web Worker" appear.',
      },
      {
        id: 'zoom-lod',
        action: 'Zoom in and out with the mouse wheel.',
        notice: 'Far out: tiny squares. Closer: a shape per node type. Very close: labels (at most 150).',
      },
      {
        id: 'click-node',
        action: 'Click one node on the canvas.',
        notice: 'The details panel opens. No DOM element exists for it: a quadtree found it from the mouse position.',
      },
      {
        id: 'react-flow',
        action: 'Switch to React Flow with 2,000 nodes, then turn on "Draw only what is on screen".',
        notice:
          'FPS is low with the DOM renderer; virtualizing improves it. A note says React Flow shows 2,000 of 4,998.',
      },
      {
        id: 'hidden-tab',
        action: 'Switch to another browser tab and come back.',
        notice: 'The FPS row says "paused, tab hidden" while away, then restarts with a fresh reading.',
      },
      {
        id: 'size-change',
        action: 'Change the size select to 1000.',
        notice: 'A new GET /identity/sample?size=1000 (size is in the query key) and the layout restarts.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/identity/sample',
        when: 'You open the Large sample tab or change the size.',
        permission: 'identity:read',
        sends: 'Query ?size= (500, 1000, 2000 or 5000; the server allows 50 to 10,000).',
        returns: '{ nodes: [{id,type,label}], links: [[sourceIdx,targetIdx,confidence]] }',
        cache: "['identity-graph','sample',size], staleTime 5 min, no refetch on focus",
        explain:
          'Links are index pairs, not objects, so the payload is small and ready for typed arrays. In the mock server this route is registered before /identity/:customerId, or "sample" would be read as a customer id.',
      },
    ],
    state: [
      {
        what: 'Sample size, renderer, virtualize switch',
        home: 'url',
        why: 'Search params, so a link reproduces the same experiment.',
      },
      {
        what: 'Selected node on this page',
        home: 'local-state',
        why: 'Not worth a URL here; useState in SampleRoute.',
      },
      { what: 'Sample data', home: 'tanstack-query', why: 'Cached 5 minutes, aborted when you leave.' },
      {
        what: 'Node positions streamed from the worker',
        home: 'local-state',
        why: 'useForceLayout keeps them in state; the worker sends them, React only draws.',
      },
      {
        what: 'Worker run id',
        home: 'ref',
        why: 'Not for rendering. It drops stale messages from an older run.',
      },
      {
        what: 'Canvas camera, hover, rAF handle, quadtree',
        home: 'ref',
        why: 'Changes many times per second; one requestAnimationFrame redraw instead of re-renders.',
      },
      {
        what: 'FPS number',
        home: 'local-state',
        why: 'Updated once a second, so one render per second and not per frame.',
      },
      {
        what: 'Tab visible or hidden',
        home: 'external-store',
        why: 'useSyncExternalStore on document.visibilityState: the browser owns the truth.',
      },
      {
        what: 'identity-canvas feature flag',
        home: 'redux',
        why: 'When off, the tab disappears and the URL shows "The large sample is turned off."',
      },
    ],
    flows: [
      {
        title: 'Force layout in a Web Worker',
        steps: [
          'SampleRoute calls useQuery for GET /identity/sample?size=5000.',
          'fromSample builds the RenderGraph (cap 2,000 for React Flow, 10,000 for canvas).',
          'useForceLayout creates a worker port, bumps runId and resets positions to a spiral.',
          'It posts a start message with the links packed in one Float32Array (transferred, not copied).',
          'The worker runs 3 d3-force ticks, posts a new positions Float32Array, then setTimeout(0) so a stop can get in.',
          'The hook ignores messages with an old runId; each good message is one setState.',
          'The worker stops when the simulation cools or after 600 ticks (about 300 steps seen).',
        ],
      },
      {
        title: 'One canvas frame',
        steps: [
          'New positions arrive, so the quadtree is rebuilt once.',
          'invalidate() schedules one requestAnimationFrame (only if none is pending).',
          'planFrame picks nodes inside the visible rectangle plus a margin (culling).',
          'Below zoom 0.9 nodes are squares; above, each type has a shape; labels from zoom 1.8.',
          'One path and one fill per node type; one stroke per link style (batching).',
          'Draw stats go to the perf panel at most every 500 ms.',
        ],
      },
      {
        title: 'Click a node on a canvas',
        steps: [
          'The mouse event gives screen coordinates.',
          'The camera converts them to world coordinates.',
          'quadtree.find(x, y, radius) returns the nearest node in about O(log n).',
          'onSelect fires and the details panel opens.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Web Worker with a typed message protocol',
        file: `${FEATURE}/worker/protocol.ts`,
        why: 'Discriminated unions, type guards on unknown data, runId on every message, transferable buffers.',
      },
      {
        name: 'Layout engine with injected post and schedule',
        file: `${FEATURE}/worker/layout-engine.ts`,
        why: 'The same engine runs in a worker, on the main thread and in unit tests.',
      },
      {
        name: 'Adapter with main-thread fallback',
        file: `${FEATURE}/worker/layout-client.ts`,
        why: 'Same LayoutPort for a Worker and a fallback; tests have no Worker.',
      },
      {
        name: 'Quadtree hit testing',
        file: `${FEATURE}/renderers/canvas/hit-test.ts`,
        why: 'A canvas cannot tell what was clicked; the quadtree is built once per positions array.',
      },
      {
        name: 'Viewport culling and level of detail',
        file: `${FEATURE}/renderers/canvas/draw.ts`,
        why: 'Draw only what is visible, with cheaper shapes when zoomed out. planFrame is pure and unit tested.',
      },
      {
        name: 'Honest FPS meter with Page Visibility',
        file: 'apps/portal/src/shared/perf/useFps.ts',
        why: 'Browsers pause rAF in hidden tabs, so the meter stops and says "paused, tab hidden".',
      },
      {
        name: 'Index-based RenderGraph with Float32Array positions',
        file: `${FEATURE}/model/render-graph.ts`,
        why: 'Cheap to transfer to a worker and cheap for a canvas loop.',
      },
    ],
    roles: [
      { role: 'admin', sees: 'Full access, and can switch the identity-canvas flag off in the Developer panel.' },
      { role: 'marketer', sees: 'Can open the sample; emails and phones in the details are masked on the server.' },
      { role: 'analyst', sees: 'Can open the sample and see real emails and phones. Nobody merges or splits here.' },
      { role: 'viewer', sees: 'No identity:read: a "No access" page and no request.' },
    ],
    tests: [
      {
        action: 'Choose React Flow at 2,000 nodes, then turn on "Draw only what is on screen".',
        expect: 'FPS rises with virtualization. Treat numbers as relative, not absolute.',
      },
      {
        action: 'Press "Stop layout" while it runs, then "Restart layout".',
        expect: 'Positions freeze, then a new run starts. Old worker messages are ignored (runId).',
      },
      {
        action: 'Switch to another browser tab and back.',
        expect: 'The FPS row says "paused, tab hidden", then a dash, then a new number after one second.',
      },
      {
        action: 'Developer panel: turn the identity-canvas flag off.',
        expect: 'The Large sample tab disappears and the URL shows "The large sample is turned off."',
      },
      {
        action: 'Developer panel: error rate 100, open the sample.',
        expect: 'Error state with Retry.',
      },
      {
        action: 'Focus the canvas and use arrows, Shift+arrows, + - 0, Enter, Escape.',
        expect:
          'Arrows select the nearest node, Shift pans, +/- zoom, 0 fits, and a live region announces the selection.',
      },
      {
        action: 'Switch the theme to dark.',
        expect: 'The canvas recolours (colours come from CSS variables via useThemeColors).',
      },
    ],
    sayIt: [
      {
        question: 'Why a Web Worker for the force layout?',
        answer:
          'The physics runs hundreds of ticks over thousands of nodes and would freeze input on the main thread. The worker streams positions in small steps as transferable Float32Arrays, and a run id drops stale answers. The same engine also runs on the main thread as a fallback.',
      },
      {
        question: 'How do you click a node on a canvas?',
        answer:
          'A canvas does not know what it drew. I convert the mouse to world coordinates with the camera and ask a d3 quadtree for the nearest node in a radius. The tree is rebuilt only when positions change.',
      },
      {
        question: 'How do you keep 5,000 nodes fast?',
        answer:
          'Culling draws only what is visible. Level of detail uses tiny squares when zoomed out and labels only when zoomed in. I batch draw calls per node type and schedule one requestAnimationFrame per change.',
      },
      {
        question: 'Tell me about a bug you found and fixed.',
        answer:
          'The canvas stayed blank in the dev server. Strict Mode mounts, unmounts and mounts again. My cleanup cancelled the animation frame but left its old id in a ref, so invalidate thought a frame was already scheduled. The fix resets the ref to null, with a Strict Mode test.',
      },
      {
        question: 'Why is the FPS meter paused in a hidden tab?',
        answer:
          'Browsers pause requestAnimationFrame in background tabs, so a number would be misleading. I read the Page Visibility API with useSyncExternalStore, stop the meter, and start a new one when the tab returns.',
      },
      {
        question: 'Why transfer buffers instead of copying?',
        answer:
          'Transferring a Float32Array moves ownership to the other thread with no copy. For thousands of positions every few milliseconds, that avoids the copy cost and garbage.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/routes/SampleRoute.tsx`,
        why: 'The page: query, renderer choice, perf panel and layout controls.',
      },
      {
        path: `${FEATURE}/hooks/useForceLayout.ts`,
        why: 'The page side of the worker: runId, transfer, setState per message.',
      },
      {
        path: `${FEATURE}/worker/layout-engine.ts`,
        why: 'The worker side: d3-force in small steps, MAX_TICKS 600.',
      },
      {
        path: `${FEATURE}/renderers/canvas/CanvasRenderer.tsx`,
        why: 'Refs, rAF, the Strict Mode fix, keyboard and wheel handling.',
      },
      {
        path: `${FEATURE}/renderers/canvas/draw.ts`,
        why: 'planFrame (culling) and drawGraph (level of detail, batching).',
      },
    ],
    walkthrough: 'docs/walkthrough/03-identity-graph.md',
  },
];

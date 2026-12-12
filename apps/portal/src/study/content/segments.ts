/**
 * WHAT   Study cards for Segments: the list, the create wizard and the rule editor.
 * WHY    Segments show typed rule trees, undo, autosave, optimistic updates and a 409 conflict flow.
 * TOPIC  Discriminated unions; Zustand store per instance; command pattern; optimistic concurrency.
 * HOW    Each object below is one `StudyPage`; the registry picks it by route (most specific first).
 * SEE    docs/walkthrough/04-segments-copilot.md (the long form of the same content)
 */
import type { StudyPage } from './types.ts';

const SEG = 'apps/portal/src/features/segments';
const CHAPTER_FILE = 'docs/walkthrough/04-segments-copilot.md';

export const pages: readonly StudyPage[] = [
  {
    id: 'segments-list',
    chapter: 4,
    title: 'Segments: the list',
    routes: ['/segments'],
    summary:
      'A segment is a saved audience: rules like "city is Dubai AND tier is Gold" that pick customers from the whole base. Marketing tools use segments to decide who gets a campaign. This page lists them, searches them, and lets writers duplicate or delete.',
    screen: [
      {
        name: 'Title and New segment button',
        component: 'SegmentListRoute',
        file: `${SEG}/routes/SegmentListRoute.tsx`,
        note: 'The button shows only with segments:write and the segment-wizard flag.',
      },
      {
        name: 'Search box (?q=)',
        component: 'SegmentListRoute',
        file: `${SEG}/routes/SegmentListRoute.tsx`,
        note: 'The text lives in the URL and uses replace, so typing adds no history entries.',
      },
      {
        name: 'Segments table',
        component: 'SegmentListRoute',
        file: `${SEG}/routes/SegmentListRoute.tsx`,
        note: 'Name link with summary, status, size, owner, updated, actions. A seg_tmp_ row is the optimistic "Saving…" copy.',
      },
      {
        name: 'Delete confirmation',
        component: 'DeleteDialog',
        file: `${SEG}/components/dialogs.tsx`,
        note: 'Asks first; the row vanishes at once and comes back if the server fails.',
      },
    ],
    tryIt: [
      {
        id: 'open-list',
        action: 'Sign in as Marketer and open Segments.',
        notice: 'Three seeded segments. One GET /segments in the request log.',
      },
      {
        id: 'search',
        action: 'Type "gold" in the search box, then clear it.',
        notice:
          'The URL becomes /segments?q=gold and a GET /segments?q=gold fires. The old rows stay until the new ones arrive.',
      },
      {
        id: 'prefetch',
        action: 'Hover (do not click) the first segment name.',
        notice: 'A GET /segments/:id fires. That is prefetch on hover.',
      },
      {
        id: 'open-editor',
        action: 'Click that segment name.',
        notice: 'The editor opens with no extra wait for that request, because it is already cached.',
      },
      {
        id: 'duplicate',
        action: 'Go back and press the Duplicate icon.',
        notice:
          'A "Copy of ..." row appears at once, before the server answers. A GET /segments/:id then POST /segments follow.',
      },
      {
        id: 'delete',
        action: 'Delete the copy and confirm.',
        notice: 'The dialog asks first, the row vanishes at once, then DELETE /segments/:id goes out.',
      },
      {
        id: 'empty',
        action: 'Search for "zzz".',
        notice: 'A "no results" empty state shows.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/segments',
        when: 'You open the list or type in the search box (?q=).',
        permission: 'segments:read',
        sends: 'Query ?q= (left out when empty).',
        returns: '{ items: SegmentSummary[] } with summary, conditionCount, size, version. No rule tree.',
        cache: "['segments','list',{q}], staleTime 30 s, keepPreviousData",
        explain:
          'The list returns light summaries, not the full rule tree. keepPreviousData keeps the old rows on screen while a new search loads.',
      },
      {
        method: 'GET',
        path: '/segments/:id',
        when: 'You hover or focus a name, or press Duplicate.',
        permission: 'segments:read',
        sends: 'The segment id in the path.',
        returns: 'The full Segment with its rule tree and version.',
        cache: "['segments','detail',id], staleTime 30 s",
        explain: 'Prefetch on intent: the data is warm before the click, so the editor opens fast.',
      },
      {
        method: 'POST',
        path: '/segments',
        when: 'You press Duplicate.',
        permission: 'segments:write',
        sends: 'A SegmentDraft (no version).',
        returns: '201 and the new Segment (version 1).',
        cache: "Mutation. Optimistic row first, then invalidate ['segments','list'] on settle.",
        explain:
          'Optimistic update: cancel list queries, snapshot all cached lists, patch them, roll back with an error toast if it fails.',
      },
      {
        method: 'DELETE',
        path: '/segments/:id',
        when: 'You confirm Delete.',
        permission: 'segments:write',
        sends: 'The segment id in the path.',
        returns: '204 with no body.',
        cache: 'Mutation. Optimistic removal, rollback on error, invalidate lists on settle.',
        explain: 'Deleting feels instant because the row is removed before the server answers.',
      },
    ],
    state: [
      {
        what: 'Segment list',
        home: 'tanstack-query',
        why: 'Server data: caching, abort, retry and invalidation.',
      },
      {
        what: 'Search text q',
        home: 'url',
        why: 'Shareable and survives reload. Uses replace so typing adds no history entries.',
      },
      {
        what: 'Delete dialog target',
        home: 'local-state',
        why: 'Pure UI state of one route.',
      },
      {
        what: 'Role, token and flags',
        home: 'redux',
        why: 'Shell-wide session and flags slices. The token is also saved in localStorage as atlas.token.',
      },
      {
        what: 'Mock segment data',
        home: 'server',
        why: 'The mock server keeps it in memory and in localStorage key atlas.mock-segments.',
      },
    ],
    flows: [
      {
        title: 'Optimistic duplicate',
        steps: [
          'You press the Duplicate icon.',
          'The list queries are cancelled and the cached lists are snapshotted.',
          'A temporary row (id seg_tmp_...) is added with "Saving…".',
          'GET /segments/:id then POST /segments go out.',
          'On error the snapshot is restored and an error toast shows.',
          'On settle the lists are invalidated and refetched.',
        ],
      },
      {
        title: 'Prefetch on hover',
        steps: [
          'Pointer or focus lands on a segment name link.',
          'The link calls queryClient.query(segmentDetailQuery(id)).',
          'The detail lands in the cache for 30 s.',
          'The click opens the editor with data already there.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Optimistic update with rollback',
        file: `${SEG}/routes/SegmentListRoute.tsx`,
        why: 'Duplicate and Delete feel instant and undo themselves on failure.',
      },
      {
        name: 'Prefetch on intent',
        file: `${SEG}/routes/SegmentListRoute.tsx`,
        why: 'Hover or focus warms the cache so the editor opens fast.',
      },
      {
        name: 'Query key factory and queryOptions',
        file: `${SEG}/api.ts`,
        why: 'segmentKeys and segmentListQuery keep URLs out of components (repository pattern).',
      },
      {
        name: 'Search text in the URL',
        file: `${SEG}/routes/SegmentListRoute.tsx`,
        why: 'Shareable, survives reload, and keepPreviousData avoids flicker.',
      },
    ],
    roles: [
      { role: 'admin', sees: 'Full list: New segment button, Duplicate and Delete icons.' },
      { role: 'marketer', sees: 'Same as admin: segments:write, so New segment, Duplicate and Delete.' },
      { role: 'analyst', sees: 'List only (segments:read). No New segment button and no Actions column.' },
      { role: 'viewer', sees: 'Same as analyst: read only. Pipelines is not in the nav.' },
    ],
    tests: [
      {
        action: 'Developer panel: error rate 100, open the list.',
        expect: 'Error state with a Retry button.',
      },
      {
        action: 'Developer panel: raise maximum latency, then type in the search box.',
        expect: 'The old rows stay while the new list loads. No flicker.',
      },
      {
        action: 'Developer panel: error rate 100, then press Duplicate.',
        expect: 'The temporary copy appears, then disappears with an error toast.',
      },
      {
        action: 'Search for "zzz", then delete all three segments.',
        expect: 'A "no results" empty state, then an empty state for no segments.',
      },
      {
        action: 'Sign in as Viewer and open /segments.',
        expect: 'The list shows with no New segment button and no Actions column.',
      },
      {
        action: 'Switch to Arabic.',
        expect: 'The page flips to RTL and the table follows the page direction.',
      },
      {
        action: 'Delete the atlas.mock-segments key in localStorage and reload.',
        expect: 'The mock data resets to the three seeded segments.',
      },
    ],
    sayIt: [
      {
        question: 'What is a segment in a CDP?',
        answer:
          'A saved audience defined by rules, like city is Dubai and tier is Gold. Marketing tools use it to decide who gets a campaign. The rules are stored as a tree, so the same segment can be evaluated, estimated and edited.',
      },
      {
        question: 'How does the optimistic duplicate work?',
        answer:
          'I cancel running list queries, snapshot the cached lists, and add a temporary row. If the server fails I restore the snapshot and show a toast. When the call settles I invalidate the lists so the server truth wins.',
      },
      {
        question: 'What is prefetch on hover?',
        answer:
          'When the pointer or focus reaches a link, I load that segment into the cache. By the time the user clicks, the data is warm and the editor opens without waiting.',
      },
      {
        question: 'Why keep the search text in the URL?',
        answer:
          'A link then reproduces the same view, and reload keeps it. I use replace so typing does not add one history entry per letter.',
      },
      {
        question: 'Why does the list not return rule trees?',
        answer:
          'The list only needs a name, a summary sentence, a count and a size. Sending the full tree for every row would waste bytes. The editor fetches the full segment when you open it.',
      },
    ],
    files: [
      {
        path: `${SEG}/routes/SegmentListRoute.tsx`,
        why: 'The list, search, prefetch and optimistic mutations.',
      },
      {
        path: `${SEG}/api.ts`,
        why: 'The query key factory and the request functions.',
      },
      {
        path: `${SEG}/components/dialogs.tsx`,
        why: 'DeleteDialog, ConflictDialog and UnsavedChangesDialog.',
      },
      {
        path: 'packages/mock-server/src/segments/handlers.ts',
        why: 'The list, detail, create, update and delete endpoints.',
      },
    ],
    walkthrough: CHAPTER_FILE,
  },
  {
    id: 'segment-wizard',
    chapter: 4,
    title: 'Segments: create wizard',
    routes: ['/segments/new'],
    summary:
      'A four-step wizard creates a segment: Details, Rules, Schedule, Review. Flat fields use a form library; the rule tree uses its own store. The Review step shows an audience estimate and a preview of matching customers.',
    screen: [
      {
        name: 'Step bar (4 buttons)',
        component: 'SegmentWizardRoute',
        file: `${SEG}/routes/SegmentWizardRoute.tsx`,
        note: 'A later step stays disabled until you reached it.',
      },
      {
        name: 'Step 1: Details',
        component: 'StatusRadios',
        file: `${SEG}/routes/SegmentWizardRoute.tsx`,
        note: 'Name, description and status (draft or active).',
      },
      {
        name: 'Step 2: Rules',
        component: 'SegmentBuilder',
        file: `${SEG}/components/SegmentBuilder.tsx`,
        note: 'The same builder as the editor, with its own new store.',
      },
      {
        name: 'Step 3: Schedule',
        component: 'ScheduleField',
        file: `${SEG}/components/wizard/ScheduleField.tsx`,
        note: 'Manual, daily or weekly.',
      },
      {
        name: 'Step 4: Review',
        component: 'ReviewStep',
        file: `${SEG}/routes/SegmentWizardRoute.tsx`,
        note: 'Summary, audience estimate and a virtualised preview of up to 500 customers.',
      },
      {
        name: 'Preview list',
        component: 'PreviewList',
        file: `${SEG}/components/wizard/PreviewList.tsx`,
        note: 'Virtualised: only visible rows are in the DOM.',
      },
    ],
    tryIt: [
      {
        id: 'open-wizard',
        action: 'On the list press New segment.',
        notice: 'The URL is /segments/new. Step 1 has focus on its heading.',
      },
      {
        id: 'bad-name',
        action: 'Leave Name empty and press Next.',
        notice: 'A field error shows and the step does not change. The form library checks with zod; no request.',
      },
      {
        id: 'details',
        action: 'Type a name and press Next.',
        notice: 'Step 2 opens and focus moves to its heading.',
      },
      {
        id: 'empty-rules',
        action: 'On Rules press Next with no rules.',
        notice:
          '"Fix the highlighted rules before you continue." shows. It is derived, so it disappears when the rules become valid.',
      },
      {
        id: 'add-rule',
        action: 'Press Add rule, open Values for City and tick Dubai.',
        notice: 'After 0.4 s one POST /segments/estimate fires. There is no request while the rule is empty.',
      },
      {
        id: 'schedule-review',
        action: 'Go Next to Schedule, then Next to Review.',
        notice: 'Review sends POST /segments/estimate with a sample of up to 500 and fills the preview list.',
      },
      {
        id: 'create',
        action: 'Press Create segment.',
        notice:
          'POST /segments goes out, a toast shows, and you land on /segments/seg_N. Back does not return to the wizard (replace).',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/segment-fields',
        when: 'The rule builder opens (step 2).',
        permission: 'segments:read',
        sends: 'Nothing.',
        returns: '{ fields: SegmentFieldDef[] } with key, type, category, labels and options.',
        cache: "['segments','fields'], staleTime Infinity",
        explain:
          'The field catalog never changes while you work. While it loads, the built-in SEGMENT_FIELDS list is used.',
      },
      {
        method: 'POST',
        path: '/segments/estimate',
        when: '400 ms after a valid rule change, and on the Review step.',
        permission: 'segments:read',
        sends: '{ root, sampleLimit } (500 on Review).',
        returns: '{ count, total, scanned, matchedInScan, sample[] }',
        cache: "['segments','estimate',{root,sampleLimit,segmentId}], staleTime 60 s, keepPreviousData, abort signal",
        explain:
          'A POST used as a read because the body is a big tree. The server scans every 50th customer (2,000 of 100,000) and scales up. It is sent only for a valid tree.',
      },
      {
        method: 'POST',
        path: '/segments',
        when: 'You press Create segment.',
        permission: 'segments:write',
        sends: 'A SegmentDraft: name, description, status, schedule, root.',
        returns: '201 and the new Segment (version 1).',
        cache: "Mutation, then invalidate ['segments','list'].",
        explain: 'Create is allowed only from the Review step and only once. The reducer ignores a second submit.',
      },
    ],
    state: [
      {
        what: 'Wizard step, reached step, submit phase',
        home: 'local-state',
        why: 'useReducer(wizardReducer) makes illegal moves impossible.',
      },
      {
        what: 'Name, description, status, schedule',
        home: 'local-state',
        why: 'react-hook-form with zodResolver: flat fields with per-step validation.',
      },
      {
        what: 'Rule tree and undo history',
        home: 'zustand',
        why: 'A Zustand vanilla store, one per wizard, passed by BuilderContext.',
      },
      {
        what: 'Validation issues',
        home: 'derived',
        why: 'Derived in render with useMemo (useTreeIssues); never stored.',
      },
      {
        what: 'Estimate and field catalog',
        home: 'tanstack-query',
        why: 'Server data with abort, keepPreviousData and caching.',
      },
      {
        what: 'Role and flags (segment-wizard)',
        home: 'redux',
        why: 'Route guards read them; RequirePermission and RequireFlag wrap the route.',
      },
    ],
    flows: [
      {
        title: 'Next button on a step',
        steps: [
          'Next calls trigger() for that step fields (react-hook-form with zod).',
          'On the Rules step it checks the rule tree with validateSegment instead.',
          'Only if valid is NEXT sent to wizardReducer.',
          'The reducer moves the step and records the furthest step reached.',
          'Focus moves to the new step heading.',
        ],
      },
      {
        title: 'Create the segment',
        steps: [
          'Create segment sends SUBMIT; it is allowed only from Review and not twice.',
          'POST /segments sends the draft.',
          'SUBMIT_OK is dispatched and the list queries are invalidated.',
          'A toast shows and navigate("/segments/seg_N", { replace: true }) runs.',
          'A ref lets this navigation pass the unsaved-changes blocker.',
        ],
      },
      {
        title: 'Estimate without a bad request',
        steps: [
          'The rule tree changes.',
          'useAudienceEstimate debounces the tree 400 ms.',
          'It checks that the debounced tree is valid, with isValid.',
          'Only then the new key starts POST /segments/estimate.',
          'The old request is aborted; the old number stays, dimmed.',
        ],
      },
    ],
    patterns: [
      {
        name: 'State machine in useReducer',
        file: `${SEG}/wizard-machine.ts`,
        why: 'Events that are not allowed in a state are ignored, so the wizard cannot reach a wrong state.',
      },
      {
        name: 'Form library for flat fields, store for the tree',
        file: `${SEG}/routes/SegmentWizardRoute.tsx`,
        why: 'Two state homes, joined on the Review step.',
      },
      {
        name: 'Route guards as layout routes',
        file: `${SEG}/index.ts`,
        why: 'RequirePermission then RequireFlag wrap /segments/new.',
      },
      {
        name: 'Unsaved-changes guard',
        file: `${SEG}/routes/SegmentWizardRoute.tsx`,
        why: 'useBlocker covers in-app navigation; useBeforeUnload covers reload and close.',
      },
      {
        name: 'Debounce, abort and keepPreviousData',
        file: `${SEG}/hooks/useAudienceEstimate.ts`,
        why: 'Fewer requests, no stale answers, and no flicker of the number.',
      },
      {
        name: 'Virtualised preview list',
        file: `${SEG}/components/wizard/PreviewList.tsx`,
        why: 'Up to 500 rows but only the visible ones are in the DOM.',
      },
    ],
    roles: [
      { role: 'admin', sees: 'Can use the wizard (segments:write, flag on).' },
      { role: 'marketer', sees: 'Can use the wizard.' },
      { role: 'analyst', sees: '"No access ... does not have the permission segments:write". No request.' },
      { role: 'viewer', sees: 'Same "No access" page as analyst.' },
    ],
    tests: [
      {
        action: 'On Rules add a City rule with no value.',
        expect: 'Red text and "Problems to fix: 1". No estimate request and no console error.',
      },
      {
        action: 'Press Next on the empty Rules step, then add a valid rule.',
        expect: 'The red alert disappears by itself when the rules become valid.',
      },
      {
        action: 'Developer panel: error rate 100, then press Create segment.',
        expect: 'The error shows in the form and you stay on Review. You can try again.',
      },
      {
        action: 'Type a name, then click another nav link.',
        expect: 'A "leave?" unsaved-changes dialog appears. Reload shows the browser warning.',
      },
      {
        action: 'Use only the keyboard through all four steps.',
        expect: 'Each Next moves focus to the new step heading. Add rule moves focus to the new field picker.',
      },
      {
        action: 'Switch to Arabic.',
        expect: 'The page flips to RTL and arrows mirror.',
      },
      {
        action: 'Open /segments/new as Viewer.',
        expect: '"No access" page.',
      },
    ],
    sayIt: [
      {
        question: 'Why useReducer for the wizard?',
        answer:
          'A wizard is a state machine. The reducer only accepts a move that is legal from the current state, so you cannot reach Review without passing Rules, or submit twice.',
      },
      {
        question: 'Why a form library and a store in the same wizard?',
        answer:
          'Name, description and schedule are flat fields, which react-hook-form with zod handles well. The rule tree is a nested structure with undo, so it has its own store. I join them on the Review step.',
      },
      {
        question: 'How did you avoid sending an estimate for an invalid tree?',
        answer:
          'There was a bug: validity was checked on the current tree but the query key used the debounced tree, so an old invalid tree was sent for up to 400 ms. The hook now takes isValid and checks the same debounced tree it sends. A test listens to every estimate answer.',
      },
      {
        question: 'How do you protect unsaved work?',
        answer:
          'useBlocker stops in-app navigation and shows a dialog, and useBeforeUnload covers reload and closing the tab. After Create, a ref lets the final navigation through.',
      },
      {
        question: 'Why is the "fix the rules" alert derived?',
        answer:
          'It used to be stored state set only by Next, so it stayed on screen after the rules became valid. Now it is "Next was pressed" AND "the tree is invalid right now", so it updates by itself.',
      },
    ],
    files: [
      {
        path: `${SEG}/routes/SegmentWizardRoute.tsx`,
        why: 'The four steps, the form, the reducer and the submit.',
      },
      {
        path: `${SEG}/wizard-machine.ts`,
        why: 'The wizard reducer: legal moves only.',
      },
      {
        path: `${SEG}/hooks/useAudienceEstimate.ts`,
        why: 'Debounce, validity check, abort and keepPreviousData.',
      },
      {
        path: `${SEG}/components/wizard/PreviewList.tsx`,
        why: 'The virtualised preview of matching customers.',
      },
    ],
    walkthrough: CHAPTER_FILE,
  },
  {
    id: 'segment-editor',
    chapter: 4,
    title: 'Segments: rule editor',
    routes: ['/segments/:segmentId'],
    summary:
      'The editor changes a segment with a recursive rule builder. It shows a live audience estimate, autosaves after 1.5 s, supports undo and redo, and handles a 409 conflict when a teammate saved first. A Co-pilot sheet can propose new rules.',
    screen: [
      {
        name: 'Header: name, version, save status, Autosave, Co-pilot, Save',
        component: 'SegmentEditorRoute',
        file: `${SEG}/routes/SegmentEditorRoute.tsx`,
        note: 'The save status text has data-testid="save-status".',
      },
      {
        name: 'Feed from a pipeline link',
        component: 'FeedPipelineLink',
        file: `${SEG}/routes/SegmentEditorRoute.tsx`,
        note: 'Opens /pipelines?segment=<name> with the New pipeline dialog filled. Only with pipelines:write.',
      },
      {
        name: 'Rule builder toolbar and tree',
        component: 'SegmentBuilder',
        file: `${SEG}/components/SegmentBuilder.tsx`,
        note: 'Undo, Redo, issue count and the recursive tree.',
      },
      {
        name: 'Group of rules (recursive)',
        component: 'RuleGroupEditor',
        file: `${SEG}/components/RuleGroupEditor.tsx`,
        note: 'Memo component that renders itself for nested groups.',
      },
      {
        name: 'One rule row',
        component: 'RuleConditionRow',
        file: `${SEG}/components/RuleConditionRow.tsx`,
        note: 'Field picker, operator select and a value editor from the field registry.',
      },
      {
        name: 'Drag handle',
        component: 'DragHandle',
        file: `${SEG}/components/DragHandle.tsx`,
        note: 'Pointer drag, or ArrowUp and ArrowDown to move a rule by keyboard.',
      },
      {
        name: 'Audience estimate card',
        component: 'AudienceEstimate',
        file: `${SEG}/components/AudienceEstimate.tsx`,
        note: 'Count of total; the old number stays dimmed while a new one loads.',
      },
      {
        name: 'Summary, JSON, SQL and paste-JSON panel',
        component: 'SegmentSummaryPanel',
        file: `${SEG}/components/SegmentSummaryPanel.tsx`,
        note: 'The same tree shown in plain words, JSON and SQL.',
      },
      {
        name: 'Co-pilot side sheet',
        component: 'CopilotSheet',
        file: `${SEG}/routes/SegmentEditorRoute.tsx`,
        note: 'Holds the lazy Co-pilot panel. Accept is one undo step.',
      },
      {
        name: 'Conflict dialog',
        component: 'ConflictDialog',
        file: `${SEG}/components/dialogs.tsx`,
        note: 'Keep mine or Take theirs. Escape and outside click do nothing.',
      },
    ],
    tryIt: [
      {
        id: 'open-editor',
        action: 'Open a segment from the list (as Marketer).',
        notice:
          'GET /segments/:id, GET /segment-fields, then POST /segments/estimate?segmentId=. The card shows a number like 4,050 of 100,000.',
      },
      {
        id: 'add-rule',
        action: 'Press Add rule.',
        notice: 'A City rule with no value. Status says "Not saved: fix the rules first" and no request is sent.',
      },
      {
        id: 'tick-value',
        action: 'Open Values for City, tick Dubai, close the popup.',
        notice:
          'After 0.4 s a new estimate request. After 1.5 s PUT /segments/:id, then "All changes saved" and Version goes up by one.',
      },
      {
        id: 'undo',
        action: 'Press Undo. Then type a long number in a number rule and press Undo once.',
        notice: 'The rule disappears. The whole typed number goes away in one step, because typing is merged.',
      },
      {
        id: 'simulate-409',
        action: 'Click "Simulate a teammate\'s edit", then change the Name and wait 1.5 s.',
        notice:
          'POST /segments/:id/simulate-edit, then PUT answers 409 and the "Someone else saved this segment" dialog opens.',
      },
      {
        id: 'resolve',
        action: 'Press Take theirs; repeat the steps and press Keep mine.',
        notice:
          'Take theirs drops your edit and jumps the version. Keep mine refetches and saves on top, so the version goes up by 2 in total.',
      },
      {
        id: 'keyboard-reorder',
        action: 'Tab to a drag handle and press ArrowUp or ArrowDown.',
        notice:
          'The rule moves, a polite message says "Moved 1: City to position 1...", and focus stays on the handle.',
      },
      {
        id: 'copilot-sheet',
        action: 'Open Co-pilot, click an example, press Ask, then Replace the rules.',
        notice: 'No API request while it streams. Replace is one undo step: Undo brings back the old rules.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/segments/:id',
        when: 'The editor opens, or after Keep mine or Take theirs.',
        permission: 'segments:read',
        sends: 'The segment id in the path.',
        returns: 'The full Segment with its rule tree and version.',
        cache: "['segments','detail',id], staleTime 30 s; staleTime 0 for Keep mine and Take theirs",
        explain: 'Keep mine and Take theirs force a fresh read, because the 409 body only says "conflict".',
      },
      {
        method: 'GET',
        path: '/segment-fields',
        when: 'The rule builder opens.',
        permission: 'segments:read',
        sends: 'Nothing.',
        returns: '{ fields: SegmentFieldDef[] }',
        cache: "['segments','fields'], staleTime Infinity",
        explain: 'The catalog is stable. The built-in SEGMENT_FIELDS is used while it loads.',
      },
      {
        method: 'POST',
        path: '/segments/estimate',
        when: '400 ms after the last change to a valid rule tree.',
        permission: 'segments:read',
        sends: '{ root, sampleLimit: 20 }; ?segmentId= only for a writer.',
        returns: '{ count, total, scanned, matchedInScan, sample[] }',
        cache: "['segments','estimate',{root,sampleLimit,segmentId}], staleTime 60 s, keepPreviousData, abort signal",
        explain:
          'With ?segmentId= the server also stores the count as that segment size. A new change aborts the old request, and the handler answers 499 if aborted.',
      },
      {
        method: 'PUT',
        path: '/segments/:id',
        when: 'Autosave after 1.5 s, or the Save button.',
        permission: 'segments:write',
        sends: '{ name, description, status, schedule, root, version }',
        returns: 'The saved Segment with version + 1. Or 409 version_conflict, or 422 segment_<issue>.',
        cache: "Mutation. On success setQueryData(detail) and invalidate ['segments','list'].",
        explain:
          'Optimistic concurrency: the save carries the version it is based on. If the server is ahead it answers 409 and saves nothing. Mutations never retry.',
      },
      {
        method: 'POST',
        path: '/segments/:id/simulate-edit',
        when: 'You click "Simulate a teammate\'s edit".',
        permission: 'segments:write',
        sends: 'An empty body {}.',
        returns: 'The Segment with root flipped AND/OR and version + 1.',
        cache: 'Mutation, no cache key.',
        explain: 'A demo-only endpoint that makes the server version run ahead of yours, so you can see the 409 flow.',
      },
    ],
    state: [
      {
        what: 'Rule tree, saved copy, details, version, undo and redo history',
        home: 'zustand',
        why: 'A vanilla store, one per editor (createBuilderStore), passed by BuilderContext. Two editors never share state.',
      },
      {
        what: 'Dirty (unsaved) flag',
        home: 'derived',
        why: 'Derived: root differs from savedRoot, or details from savedDetails. Undo back to saved makes it clean.',
      },
      {
        what: 'Validation issues',
        home: 'derived',
        why: 'Derived in render with useMemo (useTreeIssues). Cheap (max 40 rules) and always in sync.',
      },
      {
        what: 'Save status (idle, saving, saved, error, conflict)',
        home: 'local-state',
        why: 'useState in useAutosave; only this page needs it.',
      },
      {
        what: 'Autosave on or off',
        home: 'local-state',
        why: 'A UI toggle in EditorBody.',
      },
      {
        what: 'Segment detail, field catalog and estimate',
        home: 'tanstack-query',
        why: 'Server data: caching, abort, retry and invalidation.',
      },
      {
        what: 'Drag state',
        home: 'local-state',
        why: 'Context from usePointerDrag; only rows and drop zones need it.',
      },
      {
        what: 'Co-pilot sheet open or closed',
        home: 'local-state',
        why: 'useState in CopilotSheet; it closes after Accept.',
      },
      {
        what: 'Mock segment data',
        home: 'server',
        why: 'Mock server memory plus localStorage key atlas.mock-segments. Each browser tab has its own copy.',
      },
    ],
    flows: [
      {
        title: 'Edit a rule and autosave',
        steps: [
          'You tick a value; the row calls actions.updateCondition(path, next).',
          'The store runs a pure tree function (updateNodeAt) that shares unchanged nodes.',
          'The edit becomes a command with apply, revert and a coalesce key; the history stores it.',
          'Only memo rows whose props changed re-render.',
          'useAudienceEstimate debounces 400 ms, checks the debounced tree is valid, then POST /segments/estimate.',
          'useAutosave starts a 1.5 s timer when dirty and valid; each change restarts it.',
          'PUT /segments/:id sends the version; on success markSaved marks the SENT tree as saved.',
        ],
      },
      {
        title: 'The 409 conflict',
        steps: [
          'A teammate saves, so the server version is ahead of yours.',
          'Your PUT carries the old version; the server answers 409 version_conflict and saves nothing.',
          'useAutosave sets status conflict and pauses the timer.',
          'ConflictDialog opens and must be answered.',
          'Keep mine: refetch with staleTime 0, then PUT your tree with the new version.',
          'Take theirs: refetch and actions.reset(root, details, version); history is cleared.',
        ],
      },
      {
        title: 'Undo with coalescing',
        steps: [
          'Every edit builds a command with a coalesceKey such as value:<nodeId>.',
          'A second edit with the same key within 1,000 ms merges into the previous step.',
          'Leaving the input calls breakCoalescing.',
          'Undo reverts one merged step; a no-op edit creates no step.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Store per instance (Zustand vanilla + context)',
        file: `${SEG}/store.ts`,
        why: 'Each editor gets its own store; key={id} resets everything when the segment changes.',
      },
      {
        name: 'Command pattern with coalescing history',
        file: 'packages/domain/src/history/history.ts',
        why: 'Undo and redo with a max depth of 100 and merged typing.',
      },
      {
        name: 'Recursive component with memo',
        file: `${SEG}/components/RuleGroupEditor.tsx`,
        why: 'Keys are node ids, not indexes, because indexes change when rules move.',
      },
      {
        name: 'Immutable edits with structural sharing',
        file: 'packages/domain/src/segments/tree.ts',
        why: 'Only the path to the change gets new identities, so memo rows skip re-rendering.',
      },
      {
        name: 'Discriminated unions and mapped types',
        file: 'packages/domain/src/segments/types.ts',
        why: 'OperatorValueMap makes a wrong operator and value pair a compile error.',
      },
      {
        name: 'One validation function for client and server',
        file: 'packages/domain/src/segments/validate.ts',
        why: 'validateSegment and parseSegment agree everywhere: UI, API and Co-pilot.',
      },
      {
        name: 'Optimistic concurrency with a version',
        file: `${SEG}/hooks/useAutosave.ts`,
        why: 'A save sends its base version; the server returns 409 when it is behind, and the user decides.',
      },
      {
        name: 'Field registry (open/closed)',
        file: `${SEG}/field-registry.ts`,
        why: 'A new field type is one entry: operators and a value editor.',
      },
      {
        name: 'Keyboard drag alternative with live region',
        file: `${SEG}/components/DragHandle.tsx`,
        why: 'Pointer users drag; keyboard users press ArrowUp or ArrowDown and hear the result.',
      },
    ],
    roles: [
      { role: 'admin', sees: 'Full editor: autosave, Save, Co-pilot sheet and the "Feed from a pipeline" link.' },
      {
        role: 'marketer',
        sees: 'Full editor and Co-pilot sheet. The pipeline link is not shown (no pipelines:write).',
      },
      {
        role: 'analyst',
        sees: 'Read-only: summary panel and estimate, no Save, no Add rule, no Co-pilot. The pipeline link is shown.',
      },
      {
        role: 'viewer',
        sees: 'Read-only like analyst, with the note "Editing needs the segments:write permission". No pipeline link.',
      },
    ],
    tests: [
      {
        action: 'Turn Autosave off, press Simulate, change the Name, press Save.',
        expect: 'The "Someone else saved this segment" dialog opens. Escape and outside click do nothing.',
      },
      {
        action: 'Resolve with Keep mine, press Simulate again, then Keep mine again.',
        expect:
          'Each Keep mine refetches the latest version first. If someone saved again, a second 409 keeps the dialog open.',
      },
      {
        action: 'Developer panel: raise maximum latency to 1,500 and change a rule twice fast.',
        expect: 'The estimate dims ("Updating…"), the old number stays and the first request is aborted.',
      },
      {
        action: 'Developer panel: raise error rate and edit a rule.',
        expect: 'Autosave shows "Save failed: ..." and does not loop. The next edit retries.',
      },
      {
        action: 'Add a rule and leave it empty.',
        expect: 'Red text on the rule, "Problems to fix: 1", no estimate and no autosave.',
      },
      {
        action: 'Add nested groups until level 4.',
        expect: 'Add group is disabled with "Groups can be nested at most 4 levels deep".',
      },
      {
        action: 'Press Ctrl+Z inside a text input, then inside the builder (not in an input).',
        expect: 'Inside an input the native undo runs. In the builder it undoes the rule change.',
      },
      {
        action: 'Open /segments/seg_999.',
        expect: 'A "not found" state (the 404 path in the route).',
      },
    ],
    sayIt: [
      {
        question: 'Explain the 409 flow.',
        answer:
          'Each segment has a version. A save sends the version it is based on. If the server is ahead, it answers 409 and saves nothing. I pause autosave and ask the user. Keep mine refetches and saves on top; Take theirs loads the server copy and clears history. Never a silent overwrite.',
      },
      {
        question: 'How does the recursive editor stay fast?',
        answer:
          'Edits are immutable with structural sharing, so only nodes on the changed path get new identities. Group and row components are memo, their props are the node and plain strings, and the store actions object never changes.',
      },
      {
        question: 'How does undo not create 30 steps for 30 keystrokes?',
        answer:
          'Each edit is a command with a coalesce key like value:<nodeId>. A second edit with the same key within one second merges into the previous step, and leaving the input ends the merge.',
      },
      {
        question: 'How do you make a wrong operator and value pair a compile error?',
        answer:
          'One type map says, for each field type, which operators exist and what value each needs. A mapped type turns it into a union of legal pairs, so number plus contains does not compile.',
      },
      {
        question: 'Why validate on the client and on the server?',
        answer:
          'The client check is for the user: it shows the problem next to the rule and saves requests. The server cannot trust the client, so it runs the same domain function and returns 422. One shared function keeps both in agreement.',
      },
      {
        question: 'Why does autosave mark the sent tree as saved?',
        answer:
          'You may keep typing while the request runs. If I marked the current tree as saved, I would lose those edits. So onSuccess calls markSaved with what was actually sent.',
      },
      {
        question: 'Why can two browser tabs not show the conflict?',
        answer:
          'Each tab runs its own copy of the mock server in memory, so tab B never sees tab A version. That is why the demo has a Simulate button.',
      },
    ],
    files: [
      {
        path: `${SEG}/routes/SegmentEditorRoute.tsx`,
        why: 'How the page wires everything, plus the Co-pilot sheet.',
      },
      {
        path: `${SEG}/store.ts`,
        why: 'The builder store: commands, undo, dirty check.',
      },
      {
        path: `${SEG}/hooks/useAutosave.ts`,
        why: 'The timer, the version check and the 409 handling.',
      },
      {
        path: `${SEG}/hooks/useAudienceEstimate.ts`,
        why: 'Debounce, validity check, abort and keepPreviousData.',
      },
      {
        path: 'packages/domain/src/segments/types.ts',
        why: 'The typed rule tree and OperatorValueMap.',
      },
    ],
    walkthrough: CHAPTER_FILE,
  },
];

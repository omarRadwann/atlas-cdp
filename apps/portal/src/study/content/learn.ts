/**
 * WHAT   Study cards for the Learn hub: home, the Topics map and the lesson page.
 * WHY    Learn is Omar's built-in course and revision tool. These cards explain how it is built
 *        (lazy lessons, use(), useDeferredValue, progress store) and how to use it for revision.
 * TOPIC  Code splitting, React 19 use() + Suspense, useSyncExternalStore over localStorage.
 * HOW    Three `StudyPage` objects. Learn makes no /api calls, so `requests` is empty on purpose:
 *        lesson files are loaded as modules, not through the mock API.
 * SEE    docs/walkthrough/07-learn.md
 */
import type { StudyPage } from './types.ts';

const FEATURE = 'apps/portal/src/features/learn';

/** All four roles have learn:read, so the role cards are the same for all three pages. */
const sameForAll = (sees: string) =>
  [
    { role: 'admin', sees },
    { role: 'marketer', sees: `${sees} (From ROLE_PERMISSIONS; not run in the browser.)` },
    { role: 'analyst', sees: `${sees} (From ROLE_PERMISSIONS; not run in the browser.)` },
    { role: 'viewer', sees },
  ] as const;

export const pages: readonly StudyPage[] = [
  {
    id: 'learn-home',
    chapter: 7,
    title: 'Learn: home',
    routes: ['/learn'],
    summary:
      'Learn is a built-in course: 74 short lessons in 10 tracks, each with an explanation, a live demo, source links and interview questions. This page lists the tracks, searches the lessons and shows your progress.',
    screen: [
      {
        name: 'Layout with sidebar',
        component: 'LearnLayout',
        file: `${FEATURE}/pages/LearnLayout.tsx`,
        note: 'The sidebar stays mounted while you move between lessons.',
      },
      {
        name: 'Sidebar: All lessons, Topics map, tracks with done/total',
        component: 'TrackNav',
        file: `${FEATURE}/components/TrackNav.tsx`,
        note: 'Collapses behind a menu button on small screens.',
      },
      {
        name: 'Title, progress badge and bar, search box, result count',
        component: 'LearnHomePage',
        file: `${FEATURE}/pages/LearnHomePage.tsx`,
        note: 'Search text is in the URL (?q=) and uses useDeferredValue.',
      },
      {
        name: 'Track cards with lesson cards',
        component: 'LearnHomePage',
        file: `${FEATURE}/pages/LearnHomePage.tsx`,
        note: 'Built from light metadata only: id, track, title, summary, order.',
      },
    ],
    tryIt: [
      {
        id: 'open-learn',
        action: 'Sign in as admin and open Learn in the sidebar.',
        notice: '10 track cards (12, 10, 7, 6, 12, 5, 6, 5, 6, 5 lessons = 74) and a progress badge "0/74".',
      },
      {
        id: 'network',
        action: 'Open DevTools, Network, filter "lesson", then reload /learn.',
        notice:
          '74 tiny ?lesson-meta files and 0 full lesson files. No /api call at all, so the request log stays empty.',
      },
      {
        id: 'search',
        action: 'Type "zustand" in the search box.',
        notice: 'URL becomes ?q=zustand. "Lessons found: 2". The list dims for a moment while it updates.',
      },
      {
        id: 'two-words',
        action: 'Search for "use memo".',
        notice: 'Both words must match. Clear the search with the clear button: ?q= is removed.',
      },
      {
        id: 'reload',
        action: 'Reload with ?q= in the URL.',
        notice: 'The search is still there. It is URL state.',
      },
      {
        id: 'open-lesson',
        action: 'Open a lesson card, for example State > Zustand.',
        notice: 'The lesson page opens. See the lesson card for the details.',
      },
    ],
    requests: [],
    state: [
      {
        what: 'Search text',
        home: 'url',
        why: '?q= makes it shareable and it survives reload. Written with replace: true, so no extra Back entries.',
      },
      {
        what: 'Lesson metadata (74 items)',
        home: 'module',
        why: 'A module constant in registry.ts: static, loaded once, eager. Not React state.',
      },
      {
        what: 'Progress (done lesson ids)',
        home: 'local-storage',
        why: 'Key atlas.learn.progress.v1, read with useSyncExternalStore, so sidebar, home and lesson update together.',
      },
      {
        what: 'Sidebar open on mobile',
        home: 'local-state',
        why: 'Only a view detail in TrackNav.',
      },
    ],
    flows: [
      {
        title: 'Lessons register themselves',
        steps: [
          'A lesson is one file: lessons/<track>/<slug>.lesson.tsx with export default defineLesson({...}).',
          'registry.ts has an eager glob with query ?lesson-meta that loads only metadata.',
          'A Vite plugin reads the file with the TypeScript compiler API (an AST, it never runs the code).',
          'It returns {id, track, title, summary, order} as a tiny module.',
          'A second, lazy glob gives one loader per lesson for later.',
          'sortLessons checks ids and orders by track, order, title. Adding a lesson means adding one file.',
        ],
      },
      {
        title: 'Search with useDeferredValue',
        steps: [
          'You type: setQuery writes ?q= with replace: true.',
          'The input updates at once (urgent).',
          'The list uses useDeferredValue(query), so filtering updates a moment later.',
          'The old list is dimmed while query !== deferredQuery.',
          'searchLessons keeps lessons whose title, summary, track or id contains every word.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Build-time metadata plugin',
        file: 'apps/portal/scripts/lesson-meta-plugin.ts',
        why: 'A small index up front, heavy lesson code only on demand.',
      },
      {
        name: 'import.meta.glob: eager metadata, lazy lessons',
        file: `${FEATURE}/registry.ts`,
        why: 'One chunk per lesson keeps the first load fast.',
      },
      {
        name: 'useDeferredValue for search',
        file: `${FEATURE}/pages/LearnHomePage.tsx`,
        why: 'Typing stays smooth; filtering is not urgent.',
      },
      {
        name: 'useSyncExternalStore over localStorage',
        file: `${FEATURE}/lib/progress.ts`,
        why: 'Shared, cross-tab (storage event) and tear-free. Stored data is parsed defensively.',
      },
      {
        name: 'Feature manifest with nested lazy routes',
        file: `${FEATURE}/index.ts`,
        why: 'defineFeature with requiredPermission learn:read.',
      },
    ],
    roles: sameForAll('All 74 lessons, search, progress and the Topics map.'),
    tests: [
      {
        action: 'Search for something with no match.',
        expect: 'An empty state that shows your query. The clear button removes ?q=.',
      },
      {
        action: 'Mark a lesson done in one tab and look at a second tab.',
        expect: 'The sidebar count updates through the storage event.',
      },
      {
        action: 'Delete atlas.learn.progress.v1 in DevTools and reload. Then put junk in that key.',
        expect: 'Back to 0/74. Junk is ignored, and the app shows 0.',
      },
      {
        action: 'Developer panel: set latency or errors.',
        expect: 'No effect on Learn. It does not use the mock back end.',
      },
      {
        action: 'Switch to Arabic.',
        expect: 'Page chrome flips; lesson text stays English with an "English only" note.',
      },
      {
        action: 'Tab through the search, lesson cards and sidebar.',
        expect: 'Everything is reachable with the keyboard. The result count is an aria-live region.',
      },
    ],
    sayIt: [
      {
        question: 'How do you keep a content-heavy section fast?',
        answer:
          'The list needs only titles and summaries, so a Vite plugin extracts them at build time. Each lesson with its demo is its own lazy chunk. Opening /learn fetches 74 tiny files and no lesson code.',
      },
      {
        question: 'Why useDeferredValue for the search?',
        answer:
          'Typing is urgent, filtering is not. React updates the input first and the list after, and I dim the old list in between. With 74 lessons it is cheap, but it is the right pattern for bigger lists.',
      },
      {
        question: 'How is progress stored?',
        answer:
          'In localStorage behind a small store with subscribe and getSnapshot, read through useSyncExternalStore. Every component sees the same value, other tabs update through the storage event, and the stored value is parsed defensively.',
      },
      {
        question: 'Why is search text in the URL?',
        answer: 'So a link reproduces the view, reload keeps it, and Back is not polluted (replace: true).',
      },
      {
        question: 'How do you add a lesson?',
        answer:
          'Add one file. The glob finds it, the plugin reads its metadata, and a test checks that the plugin output matches the real lesson. Nothing is listed by hand.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/registry.ts`,
        why: 'The two globs, loadLesson, the promise cache and prefetch.',
      },
      {
        path: 'apps/portal/scripts/lesson-meta-plugin.ts',
        why: 'How metadata is read at build time from the AST.',
      },
      {
        path: `${FEATURE}/pages/LearnHomePage.tsx`,
        why: 'Search with useDeferredValue and the track cards.',
      },
      {
        path: `${FEATURE}/lib/progress.ts`,
        why: 'The external store over localStorage.',
      },
    ],
    walkthrough: 'docs/walkthrough/07-learn.md',
  },
  {
    id: 'learn-topics',
    chapter: 7,
    title: 'Learn: Topics map (your revision checklist)',
    routes: ['/learn/topics'],
    summary:
      'The Topics map lists each line of a senior front-end job description and shows where Atlas covers it: a screen, files and lessons. It is not CDP data. Omar: use it as your revision checklist.',
    screen: [
      {
        name: 'Topics map page (11 cards)',
        component: 'TopicsMapPage',
        file: `${FEATURE}/pages/TopicsMapPage.tsx`,
        note: 'One card per TOPICS_MAP entry: job line, summary, then Screens, Files, Lessons.',
      },
      {
        name: 'The data behind the cards',
        component: 'TOPICS_MAP',
        file: `${FEATURE}/topics-map.ts`,
        note: 'Add a card by adding data. A test checks every lesson id and file exists.',
      },
      {
        name: 'Source links (open GitHub in a new tab)',
        component: 'SourceLink',
        file: `${FEATURE}/components/SourceLink.tsx`,
        note: 'Unique link names for screen readers.',
      },
    ],
    tryIt: [
      {
        id: 'open-map',
        action: 'Open "Topics map" in the Learn sidebar.',
        notice: '11 cards, one per job-description line.',
      },
      {
        id: 'checklist',
        action: 'Take the first card. Read the job line and the summary.',
        notice: 'This is your revision checklist: go card by card.',
      },
      {
        id: 'screen',
        action: 'Click a Screens link.',
        notice: 'The app opens that screen. Open it and click around. The Study panel for that page has the details.',
      },
      {
        id: 'files',
        action: 'Click a Files link.',
        notice: 'GitHub opens in a new tab. Read the file header first.',
      },
      {
        id: 'lessons',
        action: 'Click a Lessons link.',
        notice: 'The lesson opens. Read it and then say its interview answer out loud.',
      },
      {
        id: 'say',
        action: 'Close the page and say the answer for that job line out loud.',
        notice: 'If you get stuck, open the screen, files and lessons again. Then go to the next card.',
      },
    ],
    requests: [],
    state: [
      {
        what: 'Topics data (11 cards)',
        home: 'module',
        why: 'A static module constant in topics-map.ts. The page is data-driven.',
      },
      {
        what: 'Your progress',
        home: 'local-storage',
        why: 'Lesson links show the same done state as the sidebar, from atlas.learn.progress.v1.',
      },
    ],
    flows: [
      {
        title: 'Revise one job-description line',
        steps: [
          'Read the line on the card.',
          'Open the screen link and use the page.',
          'Open the listed files and read the header comments.',
          'Open the lessons and read the explanation.',
          'Say the interview answer out loud.',
          'Move to the next card.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Data-driven page',
        file: `${FEATURE}/topics-map.ts`,
        why: 'Add a card by adding data. A test checks every lesson id is in the registry and every file exists on disk.',
      },
      {
        name: 'Unique, accessible link names',
        file: `${FEATURE}/components/SourceLink.tsx`,
        why: 'Screen reader users can tell the links apart.',
      },
    ],
    roles: [
      { role: 'admin', sees: 'The same Topics map.' },
      { role: 'marketer', sees: 'The same map. (From ROLE_PERMISSIONS; not run in the browser.)' },
      { role: 'analyst', sees: 'The same map. (From ROLE_PERMISSIONS; not run in the browser.)' },
      {
        role: 'viewer',
        sees: 'The same map. Links to screens like /identity or /pipelines hit the permission guard, because a viewer has no nav link there (guard not tested here).',
      },
    ],
    tests: [
      {
        action: 'Follow a screen link that your role cannot open (viewer to /pipelines).',
        expect: 'The permission guard shows the "No access" page. Not tested by the author.',
      },
      {
        action: 'Open the Files link with the keyboard.',
        expect: 'It opens GitHub in a new tab.',
      },
      {
        action: 'Switch to Arabic.',
        expect: 'Chrome flips; the card content stays English.',
      },
      {
        action: 'Reload on /learn/topics.',
        expect: 'The page restores. It is a plain route.',
      },
    ],
    sayIt: [
      {
        question: 'Where have you done X? (a line from the job description)',
        answer:
          'I open the Topics map. Each line has a screen to open, files to read and lessons to revise, and a test keeps those paths real.',
      },
      {
        question: 'How do you stop the map from going out of date?',
        answer:
          'It is typed data with a test. The test fails if a lesson id is missing from the registry or a file is missing on disk.',
      },
      {
        question: 'Why data and not hand-written JSX?',
        answer: 'Adding a card is adding an object. The layout and the checks never change.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/topics-map.ts`,
        why: 'The 11 job-description lines with screens, files and lessons. Read it end to end before the interview.',
      },
      {
        path: `${FEATURE}/pages/TopicsMapPage.tsx`,
        why: 'How the data becomes cards.',
      },
      {
        path: `${FEATURE}/components/SourceLink.tsx`,
        why: 'The file links to GitHub.',
      },
    ],
    walkthrough: 'docs/walkthrough/07-learn.md',
  },
  {
    id: 'learn-lesson',
    chapter: 7,
    title: 'Learn: a lesson',
    routes: ['/learn/:track/:slug'],
    summary:
      'One lesson: an explanation, a live demo you can change, links to the real source and interview questions. The lesson code is a separate chunk that loads when you open it, and its neighbours load while you read.',
    screen: [
      {
        name: 'Lesson page (title, summary, Say it, Mark as done, Previous/Next)',
        component: 'LessonPage',
        file: `${FEATURE}/pages/LessonPage.tsx`,
        note: 'use(loadLesson(id)) inside Suspense; focus moves to the title.',
      },
      {
        name: 'Live demo in its own error boundary',
        component: 'DemoBoundary',
        file: `${FEATURE}/components/DemoBoundary.tsx`,
        note: 'If the demo crashes, only the demo shows an error and a restart button.',
      },
      {
        name: 'View source in Atlas',
        component: 'SourceLink',
        file: `${FEATURE}/components/SourceLink.tsx`,
        note: 'Links to the real files on GitHub.',
      },
      {
        name: 'Interview questions',
        component: 'Quiz',
        file: `${FEATURE}/components/Quiz.tsx`,
        note: 'Answers are local state and are not saved.',
      },
    ],
    tryIt: [
      {
        id: 'open-state',
        action: 'Open State > Zustand from the Learn home.',
        notice:
          'A "Loading…" spinner for a moment. Sections: Explanation, Say it in the interview, Try it, View source in Atlas, Interview questions.',
      },
      {
        id: 'network',
        action: 'Watch DevTools Network, filter "lesson".',
        notice:
          '3 full lesson files: this one plus its two neighbours (prefetch). No ?lesson-meta again and no /api call.',
      },
      {
        id: 'demo',
        action: 'Use the demo.',
        notice: 'It sits in its own card. If it crashes, only the demo shows an error with a restart button.',
      },
      {
        id: 'done',
        action: 'Press Mark as done.',
        notice:
          'Sidebar count and home badge go up. Reload: it stays (saved in your browser, key atlas.learn.progress.v1).',
      },
      {
        id: 'next',
        action: 'Press Next.',
        notice: 'It opens at once because it was prefetched. Only one new neighbour is fetched.',
      },
      {
        id: 'crash',
        action: 'Open the "Error boundaries" lesson and trigger the crash.',
        notice: 'The page stays alive. Press restart to remount the demo (it changes a key).',
      },
      {
        id: 'unknown',
        action: 'Open /learn/foo/bar.',
        notice: '"Lesson not found" with a button back to Learn home.',
      },
    ],
    requests: [],
    state: [
      {
        what: 'Which lesson is open',
        home: 'url',
        why: 'The path :track/:slug gives deep links and a working Back button.',
      },
      {
        what: 'Loaded lesson code (promise cache and loaded values)',
        home: 'module',
        why: 'Module-level maps in registry.ts. use() needs the same promise on every render.',
      },
      {
        what: 'Progress (done lesson ids)',
        home: 'local-storage',
        why: 'Key atlas.learn.progress.v1 through progressStore and useSyncExternalStore. It is per browser, not per user.',
      },
      {
        what: 'Demo state',
        home: 'local-state',
        why: 'Inside each demo. DemoBoundary resets it by changing a key.',
      },
      {
        what: 'Quiz answers',
        home: 'local-state',
        why: 'Local to Quiz.tsx. Not saved.',
      },
    ],
    flows: [
      {
        title: 'Opening a lesson',
        steps: [
          '/learn/state/zustand matches :track/:slug (a lazy route in index.ts).',
          'The page finds the lesson in the light list. Unknown id shows "Lesson not found".',
          'It renders <Suspense key={lesson.id}> around LoadedLesson. The key resets page and demo.',
          'LoadedLesson does getLoadedLesson(id) ?? use(loadLesson(id)).',
          'loadLesson calls the lazy loader and caches the promise. A failed download is removed so retry works.',
          'use() suspends until the chunk arrives; the spinner shows. Then LessonView renders.',
          'Effects move focus to the title and call prefetchLesson for Previous and Next.',
        ],
      },
      {
        title: 'Mark as done',
        steps: [
          'You press Mark as done.',
          'progressStore.setDone writes a sorted JSON array to localStorage.',
          'It notifies the listeners.',
          'useProgress (useSyncExternalStore) re-reads the cached snapshot.',
          'Sidebar, home badge and the button all update together.',
        ],
      },
    ],
    patterns: [
      {
        name: 'React 19 use() + Suspense',
        file: `${FEATURE}/pages/LessonPage.tsx`,
        why: 'Read a promise during render; the boundary shows the fallback.',
      },
      {
        name: 'Promise cache with eviction on failure',
        file: `${FEATURE}/registry.ts`,
        why: 'The same promise every render, and a retry works after a failed download.',
      },
      {
        name: 'Prefetch neighbours',
        file: `${FEATURE}/pages/LessonPage.tsx`,
        why: 'Next and Previous feel instant. Errors are ignored and retried on open.',
      },
      {
        name: 'Key to reset state',
        file: `${FEATURE}/components/DemoBoundary.tsx`,
        why: 'A changing key remounts the demo, so there is no stale state.',
      },
      {
        name: 'Class error boundary per demo',
        file: `${FEATURE}/components/DemoBoundary.tsx`,
        why: 'One broken demo cannot break the page.',
      },
      {
        name: 'Template literal types for lesson ids and paths',
        file: `${FEATURE}/types.ts`,
        why: 'A wrong id or path fails at compile time. defineLesson checks the id starts with the track.',
      },
    ],
    roles: sameForAll('The same lesson and the same requests.'),
    tests: [
      {
        action: 'DevTools: throttle the network and open a lesson you have not opened.',
        expect: 'A "Loading…" spinner shows while the chunk downloads.',
      },
      {
        action: 'Go offline and open a new lesson, then go online and retry.',
        expect: 'The load fails and is not cached, so the retry works.',
      },
      {
        action: 'Reload on /learn/state/zustand.',
        expect: 'The lesson restores from the URL.',
      },
      {
        action: 'Home, lesson, Next, then Back.',
        expect: 'Back goes to the previous lesson. Search changes do not add history entries.',
      },
      {
        action: 'Open a lesson with the keyboard and Tab on.',
        expect: 'Focus starts on the lesson title. "Mark as done" has aria-pressed.',
      },
      {
        action: 'Switch to Arabic and toggle dark mode.',
        expect: 'Chrome flips but lesson text stays English. Code blocks and demos follow the theme.',
      },
    ],
    sayIt: [
      {
        question: 'What does use() do here?',
        answer:
          'The lesson route reads a cached promise with use(). React suspends until the chunk loads, and the Suspense boundary shows a spinner. The promise is cached per id because use needs the same promise on every render.',
      },
      {
        question: 'How do you stop one bad demo from breaking the page?',
        answer: 'Each demo is wrapped in an error boundary with a restart button that changes a key to remount it.',
      },
      {
        question: 'Why prefetch the neighbours?',
        answer:
          'Most people press Next. While you read, I fetch the previous and next lessons, so Next opens instantly. Failures are ignored and retried when you open it.',
      },
      {
        question: 'Why a key on Suspense?',
        answer: 'A new lesson id means a new key, so React resets the page and the demo state.',
      },
      {
        question: 'How is progress stored?',
        answer:
          'In localStorage behind a small store, read with useSyncExternalStore. Other tabs update through the storage event, and bad data is ignored.',
      },
      {
        question: 'Why does a lesson have no API call?',
        answer:
          'The text is code in the app. A Vite plugin builds a small index, and each lesson is a lazy chunk, so no server is needed.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/pages/LessonPage.tsx`,
        why: 'use(), Suspense, prefetch, focus and DemoBoundary.',
      },
      {
        path: `${FEATURE}/registry.ts`,
        why: 'loadLesson, the promise cache and the globs.',
      },
      {
        path: `${FEATURE}/components/DemoBoundary.tsx`,
        why: 'The error boundary with a restart button.',
      },
      {
        path: `${FEATURE}/lib/progress.ts`,
        why: 'The localStorage store behind Mark as done.',
      },
    ],
    walkthrough: 'docs/walkthrough/07-learn.md',
  },
];

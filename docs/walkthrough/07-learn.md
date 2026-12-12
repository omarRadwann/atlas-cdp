# 7. Learn hub and the Topics map  (route: /atlas-cdp/learn, /atlas-cdp/learn/topics, /atlas-cdp/learn/:track/:slug)

> Learn is a built-in course inside the app: 74 short lessons in 10 tracks, each with an explanation, a live demo you can change, links to the real source files and interview questions. The Topics map lists each line of a senior front-end job description and shows where Atlas covers it: a screen, files and lessons. It is not CDP data. It is your revision tool.

**Omar: use the Topics map (`/learn/topics`) as your revision checklist.** Go card by card. For each job-description line: open the screen, read the listed files, open the lessons, then say the answer out loud.

## Try it now

1. Sign in as **admin**, open **Learn** in the sidebar. Notice 10 track cards with a lesson count each (12, 10, 7, 6, 12, 5, 6, 5, 6, 5 = 74) and a progress badge "0/74" with a progress bar.
2. Type `zustand` in the search box. The URL becomes `?q=zustand`. Notice "Lessons found: 2" (Zustand and Jotai), and the list dims for a moment while it updates. Reload: the search is still there.
3. Open a lesson, for example **State > Zustand**. Notice the sections: Explanation, "Say it in the interview", "Try it" (the live demo), "View source in Atlas", "Interview questions".
4. Use the demo. Notice it sits in its own card: if it crashes, only the demo shows an error with a restart button.
5. Press **Mark as done**. The sidebar count for the track goes up and the home badge changes. Reload: it stays (saved in your browser).
6. Press **Next**. It opens at once, because the page already fetched the neighbours while you read.
7. Open **Topics map** in the Learn sidebar. Notice 11 cards. Click a screen link, a file link (opens GitHub in a new tab) and a lesson link.
8. Open `/learn/foo/bar`. Notice "Lesson not found" and a button back to Learn home.
9. Open the browser DevTools, Network tab, filter `lesson`. Reload `/learn`, then open one lesson. Notice the difference (see "Requests" below).

## What is on the screen

- **Learn layout** — `LearnLayout.tsx` in `pages/`. Sidebar on the start side plus an `Outlet`. The sidebar stays mounted while you move between lessons.
- **Sidebar** — `TrackNav.tsx` in `components/`. Links to "All lessons" and "Topics map", then every track with `done/total` and its lessons. On small screens it collapses behind a menu button.
- **Learn home** — `LearnHomePage.tsx`. Title, progress badge and bar, search box with a clear button, a result count, then one card per track with lesson cards.
- **Lesson page** — `LessonPage.tsx`. Track badge, title, summary, explanation, "Say it" box, demo (`DemoBoundary`), source links (`SourceLink.tsx`), interview questions (`Quiz.tsx`), "Mark as done" button, Previous / Next.
- **Topics map** — `TopicsMapPage.tsx`. One card per `TOPICS_MAP` entry: the job line, a summary, and three columns: Screens, Files, Lessons. Data is in `topics-map.ts`.
- **Lesson building blocks** — `components/` (`CodeBlock`, `Compare`, `DemoFrame`, `RenderCounter`, `LessonParts`) are used inside lesson files.

## Requests to the back end

Learn makes **no `/api` calls**. I recorded the network for admin and viewer: only `/src/...` file requests (the dev server) and the session/flags calls at sign-in. The lesson text is in the app code, not in a mock API.

| When (user action) | Method + URL | Permission | Sends | Returns (shape, 1 line) | Query key / cache |
|---|---|---|---|---|---|
| Open `/learn` | 74 x `GET /src/features/learn/lessons/<track>/<slug>.lesson.tsx?lesson-meta` | route needs `learn:read` | nothing | a tiny module: `{ id, track, title, summary, order }` | none (module cache of the browser) |
| Open one lesson | 1 x `GET .../lessons/<track>/<slug>.lesson.tsx` | `learn:read` | nothing | the full lesson module (explanation, demo, questions) | in-memory `Map` in `registry.ts` |
| While reading | 2 more `GET` for the previous and next lessons | `learn:read` | nothing | their full modules | same `Map` (prefetch) |
| Press Next | usually nothing (already loaded); then 1 new prefetch for the lesson after it | | | | |

What I saw (admin and viewer, same result):

- Opening `/learn` fetched **74** `?lesson-meta` files and **0** full lesson files.
- Opening `state/jotai` fetched exactly **3** full lesson files: `jotai` (the one opened) plus `url-state` and `zustand` (its neighbours, prefetched). No `?lesson-meta` again.
- Pressing Next from `react-internals/fiber-and-scheduling` fetched only the **one** new neighbour (`reconciliation-and-keys`).
- These are source files because the dev server does not bundle. In a production build they become one hashed chunk per lesson plus a small index. `apps/portal/scripts/check-bundle.mjs` checks that the lesson registry and heavy libraries stay out of the first load.
- The first time you open a lesson you see a spinner ("Loading…") while its chunk downloads.

## Component tree

```
LearnLayout (pages/LearnLayout.tsx)
  TrackNav (components/TrackNav.tsx)                   useProgress, lessonsByTrack
  Outlet
    LearnHomePage (pages/LearnHomePage.tsx)            ?q, useDeferredValue, searchLessons
    TopicsMapPage (pages/TopicsMapPage.tsx)
      TopicCard -> SourceLink, Link (screens, lessons)
    LessonPage (pages/LessonPage.tsx)
      Suspense key={lesson.id}
        LoadedLesson                                    use(loadLesson(id))
          LessonView
            Explanation   (from the lesson file)
            Demo          inside DemoBoundary + Suspense
            SourceLink, Quiz
            Mark as done, NeighbourLink x2
```

## Where the state lives

| State | Lives in (URL / TanStack Query / Redux / Zustand / local useState / ref) | Why there |
|---|---|---|
| Search text | URL `?q=` (`useSearchParams`) | Shareable, survives reload. Written with `replace: true`. |
| Which lesson is open | URL path `:track/:slug` | Deep links and Back button. |
| Lesson metadata (74 items) | A module constant `lessons` in `registry.ts` | Static, loaded once, eager. |
| Loaded lesson code | Module-level `cache` (promises) and `loaded` (values) maps in `registry.ts` | `use()` needs the same promise on every render. |
| Progress (done lesson ids) | `localStorage` key `atlas.learn.progress.v1`, read with `useSyncExternalStore` through `progressStore` | Persists, and every widget (sidebar, home, lesson) updates together. Also listens to the `storage` event for other tabs. |
| Sidebar open on mobile | local `useState` in `TrackNav` | Only a view detail. |
| Demo state | local state inside each demo; `DemoBoundary` resets it by changing a `key` | Fresh start on restart. |
| Quiz answers | local state in `Quiz.tsx` | Not saved. |

No TanStack Query, Redux or Zustand is used in Learn itself.

## How it works, step by step

### A. Lessons register themselves

1. A lesson is one file: `lessons/<track>/<slug>.lesson.tsx` with `export default defineLesson({ id, track, title, summary, order?, explanation, demo, sourceLinks, questions })` (`types.ts`). The type checks that the id starts with the track.
2. `registry.ts` has two globs. `import.meta.glob(..., { query: '?lesson-meta', import: 'default', eager: true })` loads **only metadata**. A second `import.meta.glob(...)` without `eager` gives one lazy loader per file.
3. Metadata comes from a Vite plugin, `apps/portal/scripts/lesson-meta-plugin.ts`. When it sees the `?lesson-meta` query it reads the lesson file with the TypeScript compiler API (an AST, so it never runs the code), finds `defineLesson({...})`, and returns `export default { id, track, title, summary, order }`. These fields must be plain literals or the build fails with a clear message.
4. `sortLessons` checks ids (prefix and duplicates) and orders by track, then `order` (default 100), then title. Adding a lesson means adding one file; nothing is listed by hand. A registry test compares the plugin output with the real lesson objects, so they cannot drift.

### B. Opening a lesson

1. `/learn/state/zustand` matches `:track/:slug` (a lazy route in `index.ts`). `Component` finds the lesson in the light list. Unknown id: "Lesson not found".
2. It renders `<Suspense key={lesson.id}>` around `LoadedLesson`. The `key` resets the page and the demo when you go to another lesson.
3. `LoadedLesson` does `getLoadedLesson(id) ?? use(loadLesson(id))`. `loadLesson` calls the lazy loader, caches the promise, and stores the result in `loaded`. A failed download is removed from the cache so a retry works.
4. React `use()` suspends until the chunk arrives; the spinner shows. Then `LessonView` renders.
5. An effect moves focus to the lesson title (for screen readers after client-side navigation). Another effect calls `prefetchLesson` for the previous and next lessons.

### C. Search and progress

1. Typing calls `setQuery`, which writes `?q=`. The list uses `useDeferredValue(query)`, so the input stays responsive while the filtered list updates a moment later; the old list is dimmed while `query !== deferredQuery`.
2. `searchLessons` (`lib/lesson-utils.ts`) keeps lessons whose title, summary, track or id contains every word of the query. It works on metadata only.
3. "Mark as done" calls `progressStore.setDone`, which writes a sorted JSON array to `localStorage` and notifies listeners. `useProgress` uses `useSyncExternalStore(subscribe, getSnapshot, getSnapshot)`. `getSnapshot` caches the parsed Set by raw string so React does not loop.

## Patterns and best practices here

- **Build-time metadata plugin** → `scripts/lesson-meta-plugin.ts` → a small index up front, heavy lesson code only on demand.
- **Code splitting, one chunk per lesson** → `registry.ts` (`import.meta.glob` lazy loaders, `loadLesson`) → fast first load.
- **React 19 `use()` + Suspense** → `LessonPage.tsx` → read a promise during render; the boundary shows the fallback.
- **Promise cache** → `registry.ts` (`cache`, `loaded`) → same promise on each render; failed loads are evicted.
- **Prefetch neighbours** → `prefetchLesson` in `LessonPage` effect → Next and Previous feel instant. Errors are ignored; opening later retries.
- **Key to reset state** → `Suspense key={lesson.id}`, `DemoBoundary` `key={attempt}` → no stale demo state.
- **Error boundary (class component) per demo** → `components/DemoBoundary.tsx` → one broken demo cannot break the page.
- **`useDeferredValue` for search** → `LearnHomePage.tsx` → typing stays smooth.
- **URL as state** → `?q=` and route params.
- **`useSyncExternalStore` over `localStorage`** → `lib/progress.ts`, `hooks/useProgress.ts` → shared, cross-tab, tear-free. Storage is parsed defensively (`unknown` in, `Set<string>` out) and survives quota and private-mode errors.
- **Template literal types** → `LessonId`, `RepoPath`, `lessonPath()` → a wrong id or path fails at compile time.
- **Generic over `LessonMeta`** → `searchLessons`, `neighbours` → the same helpers work on light or full lessons.
- **Data-driven page** → `topics-map.ts` + `TopicsMapPage.tsx` → add a card by adding data; a test checks every lesson id exists in the registry and every file exists on disk.
- **Accessibility** → focus to the title, `aria-pressed` on the done button, `aria-live` result count, native `<progress>`, unique link names, English-only content marked with `lang="en"` and `dir="ltr"`.
- **Feature manifest** → `index.ts` (`defineFeature`, `requiredPermission: 'learn:read'`, nested lazy routes).

## Roles: what changes

| Role | What they see or can do here |
|---|---|
| admin | Learn in the sidebar. All 74 lessons, search, progress, Topics map. (Checked in the browser.) |
| marketer, analyst | Same. All roles have `learn:read`. (From `ROLE_PERMISSIONS`; not run in the browser.) |
| viewer | Same as admin: same 74 lessons, same requests, same Topics map. (Checked in the browser.) Progress is stored per browser, not per user. |

The Topics map links to screens such as `/identity` or `/pipelines`. A viewer does not have those in the sidebar. Following such a link as a viewer is blocked by the app's permission guard (the guard behaviour is covered in another chapter; I did not test it here).

## Things to test like a pro

- **Offline or slow lesson load**: in DevTools throttle the network, then open a lesson you have not opened. A spinner "Loading…" shows. Go offline and open a new lesson: the load fails and is not cached, so retrying after going online works.
- **Deep link**: reload on `/learn/state/zustand` and on `/learn?q=react`. Both restore. `/learn/foo/bar` shows "Lesson not found".
- **Search**: no match shows an empty state with the query; clear button removes `?q=`. Try two words (`use memo`): both must match.
- **Progress**: mark done in one tab, look at another tab: the sidebar updates (the `storage` event). Clear `atlas.learn.progress.v1` in DevTools and reload: back to 0/74. Put junk in that key: the app ignores it and shows 0.
- **Demo crash**: the "Error boundaries" lesson crashes a demo on purpose. Press the restart button.
- **Keyboard only**: Tab to the search, lesson cards, sidebar, "Mark as done", Previous / Next. After opening a lesson, focus is on its title.
- **Arabic + RTL**: switch the language. Page chrome flips to Arabic; lesson text stays English and the page says so ("English only" note). Sidebar moves to the other side.
- **Dark mode**: toggle the theme; code blocks and demos follow it.
- **Back button**: Home, lesson, Next, Back goes to the previous lesson. Search changes do not add history entries.
- **Dev panel**: the mock back end is not used here, so latency and error settings have no effect on Learn.

## Say it in the interview

- **"How do you keep a content-heavy section fast?"** The list needs only titles and summaries, so a Vite plugin extracts that metadata at build time, which is a few kB. Each lesson, with its demo, is its own lazy chunk that loads when opened. I can show it: opening `/learn` fetches 74 tiny files and no lesson code; opening one lesson fetches that lesson and its two neighbours.
- **"What does `use()` do here?"** The lesson route reads a cached promise with `use()`. React suspends until the chunk loads, and the `Suspense` boundary shows a spinner. The promise is cached per id because `use` needs the same promise on every render.
- **"Why `useDeferredValue` for the search?"** Typing is urgent; filtering the list is not. React updates the input first and the list after, and I dim the old list in between. With only 74 lessons it is cheap, but it is the right pattern for larger lists.
- **"How is progress stored?"** In `localStorage`, behind a small store with `subscribe` and `getSnapshot`, read through `useSyncExternalStore`. Every component sees the same value, other tabs update through the `storage` event, and the stored value is parsed defensively.
- **"How do you stop one bad demo from breaking the page?"** Each demo is wrapped in an error boundary with a restart button that changes a key to remount it.
- **"Where have you done X?"** I open the Topics map. Each line of the job description has a screen to open, files to read and lessons to revise, and a test keeps those paths real.

## Open these files first

1. [registry.ts](../../apps/portal/src/features/learn/registry.ts) — the two globs, `loadLesson`, the promise cache, prefetch.
2. [lesson-meta-plugin.ts](../../apps/portal/scripts/lesson-meta-plugin.ts) — how metadata is read at build time.
3. [LessonPage.tsx](../../apps/portal/src/features/learn/pages/LessonPage.tsx) — `use()`, Suspense, prefetch, focus, `DemoBoundary`.
4. [topics-map.ts](../../apps/portal/src/features/learn/topics-map.ts) — the 11 job-description lines with screens, files and lessons. Read it end to end before the interview.
5. [progress.ts](../../apps/portal/src/features/learn/lib/progress.ts) and [LearnHomePage.tsx](../../apps/portal/src/features/learn/pages/LearnHomePage.tsx) — external store over `localStorage`, and search with `useDeferredValue`.

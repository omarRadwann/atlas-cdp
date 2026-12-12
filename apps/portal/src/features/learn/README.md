# Learn

1. **What it does.** Learn is the study hub of Atlas. It has 10 tracks of short lessons for a senior
   React and TypeScript interview. Every lesson has a written explanation, a live demo you can change,
   a "say it in the interview" line, practice questions with model answers, and links to the real
   files in Atlas that use the idea. Progress is saved in your browser.

## 2. Data flow

```mermaid
flowchart LR
  files["lessons/&lt;track&gt;/&lt;slug&gt;.lesson.tsx<br/>export default defineLesson({...})"] -->|"glob ?lesson-meta (build plugin), eager"| registry[registry.ts<br/>light index: id, track, title, summary, order]
  files -->|"glob, lazy: one chunk per lesson"| loader[loadLesson id]
  registry --> layout[LearnLayout<br/>TrackNav sidebar + Outlet]
  layout --> home[LearnHomePage<br/>?q= search + useDeferredValue]
  layout --> lesson[LessonPage<br/>Suspense key=lesson.id]
  loader -->|"use(promise)"| lesson
  lesson --> boundary[DemoBoundary + Suspense] --> demo[lesson.demo]
  lesson --> quiz[Quiz]
  progress[(localStorage)] <--> store[lib/progress.ts<br/>external store] -->|useSyncExternalStore| hook[useProgress]
  hook --> layout
  hook --> home
  hook --> lesson
```

## 3. Key decisions

| Decision                                                            | Alternative we did not choose             | Why                                                                                                                                     |
| ------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Lessons self-register with `import.meta.glob`                       | A hand-written list of lessons            | Two builders (2F, 2G) add lessons in parallel without touching a shared file.                                                           |
| A lesson is a typed object with components (`explanation`, `demo`)  | MDX files                                 | Demos are real components; types check ids, tracks and fields at compile time.                                                          |
| URL `/learn/:track/:slug` (the id is `<track>/<slug>`)              | One encoded id segment                    | Readable, shareable URLs.                                                                                                               |
| `key={lesson.id}` on the lesson view                                | Effects that reset demo state             | Changing the key is the official way to reset a subtree.                                                                                |
| Each demo inside `DemoBoundary` and `Suspense`                      | One boundary for the page                 | A crashing or lazily loading demo never hides the text or the quiz.                                                                     |
| Progress in localStorage via `useSyncExternalStore`                 | Redux slice, or useState + effect         | Not global app state; cross-tab sync and tear-free reads come for free.                                                                 |
| Search text in `?q=` with `useDeferredValue`                        | Local state + debounce                    | Shareable, survives reload; typing stays instant.                                                                                       |
| Our own tiny highlighter (`lib/highlight.ts`)                       | Shiki or Prism                            | Stage 2 adds no dependencies; the snippets are small.                                                                                   |
| Light index + one lazy chunk per lesson                             | One eager registry chunk (1.5 MB)         | Lists and search need titles only; a lesson's code loads when it is opened, and the next one is prefetched.                             |
| React Flow demos are `lazy()` imports                               | Importing `@xyflow/react` in lesson files | A lesson's chunk should hold its text; the canvas loads only when that demo renders.                                                    |
| Lesson text and demos in English, page chrome in English and Arabic | Translating every lesson                  | It is interview-preparation content in English; the body is marked `lang="en" dir="ltr"` so RTL layout and screen readers stay correct. |

## 4. File map

| File                                                           | Read it for                                                                                                                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`                                                     | The `Lesson` type, template literal ids, the `const` type parameter in `defineLesson`. `sayIt` is an optional field added in 2F.                                                            |
| `registry.ts`                                                  | Glob self-registration and validation.                                                                                                                                                      |
| `index.ts`                                                     | The feature manifest and nested lazy routes.                                                                                                                                                |
| `pages/LearnLayout.tsx`                                        | Layout routes and `<Outlet/>`.                                                                                                                                                              |
| `pages/LearnHomePage.tsx`                                      | URL state, `useDeferredValue`, empty state.                                                                                                                                                 |
| `pages/LessonPage.tsx`                                         | Reset by key, error boundary + Suspense, focus after navigation.                                                                                                                            |
| `components/`                                                  | Shared lesson parts: `RenderCounter`, `CodeBlock`, `Compare`, `SourceLink`, `Quiz`, `DemoFrame`, `Callout`, `LabeledSwitch`, `DemoBoundary`, `TrackNav`. Import from `components/index.ts`. |
| `lib/progress.ts`, `hooks/useProgress.ts`                      | An external store for `useSyncExternalStore`.                                                                                                                                               |
| `lib/highlight.ts`                                             | A sticky-regex lexer.                                                                                                                                                                       |
| `lessons/react-internals/`                                     | 12 lessons; `kit.tsx` has `slowDown`, a render-safe log store and `LogView`.                                                                                                                |
| `lessons/typescript/`                                          | 10 lessons; `lib/type-test.ts` (`Equal`/`Expect`), `lib/type-model.ts` (the conditional-type evaluator behind the demo). Each lesson has compile-time `TypeChecks`.                         |
| `lessons/react-flow/`                                          | 6 lessons; demos in `demos/`, loaded lazily.                                                                                                                                                |
| `lessons/design-system/`                                       | 5 lessons on tokens, `cva`, Radix, RTL and theming.                                                                                                                                         |
| `lessons/{state,performance,patterns,solid,testing,realtime}/` | Written by phase 2G.                                                                                                                                                                        |
| `__tests__/`                                                   | Pure helper tests, page integration tests, the lesson contract (fields, source paths exist).                                                                                                |
| `config.ts`                                                    | `SOURCE_BASE_URL` for "View source" links.                                                                                                                                                  |

## 5. Interview questions

**1. How does the Learn hub find lessons without a central list?**
Vite's `import.meta.glob('./lessons/**/*.lesson.tsx')` finds every matching file at build time. Each
file default-exports a lesson made with `defineLesson`. The registry uses the glob twice: with the
`?lesson-meta` query (a small build plugin returns only id, track, title, summary and order) for the
list, and lazily for the full lesson, one chunk per file. The registry checks that the id starts with
the track and is unique, then sorts. Adding a lesson means adding a file; no shared
file changes, which is the open/closed principle and makes parallel work safe.
_Pocket:_ "Files register themselves by convention; the registry only validates and sorts."

**2. Why is the lesson page rendered with `key={lesson.id}`?**
React Router reuses the same page component when only the URL params change. Without a key, React
would keep all the state of the previous lesson's demo, because the component type at that position
did not change. A new key tells React it is a different thing, so it unmounts the old subtree and
mounts a fresh one. This is cleaner than effects that try to reset state.
_Pocket:_ "Changing the key resets the subtree's state."

**3. How do you store progress, and why `useSyncExternalStore`?**
Progress lives in localStorage, which React does not own. `lib/progress.ts` exposes `subscribe` and
`getSnapshot`; `getSnapshot` caches the parsed Set by the raw string so it returns the same object until
data changes. `useSyncExternalStore` subscribes, re-renders on change, and guarantees one consistent
value per render. The browser `storage` event keeps two tabs in sync.
_Pocket:_ "An external store plus useSyncExternalStore gives consistent reads of data outside React."

**4. Why does a crashing demo not break the page?**
Every demo is wrapped in `DemoBoundary`, a class error boundary. When a demo throws during render,
`getDerivedStateFromError` switches to a fallback and the rest of the lesson keeps working. The
"Restart" button changes a key so the demo remounts with fresh state. Errors in event handlers are not
caught by boundaries, so demos handle those themselves.
_Pocket:_ "One boundary per demo keeps a failure local."

**5. How do you keep React Flow out of the Learn bundle?**
Anything a lesson file imports statically ships with that lesson's chunk. React Flow lessons therefore import their demos with `lazy(() => import('./demos/X.tsx'))`. The lesson
page already wraps demos in `Suspense`, so the canvas loads on first view of that demo, and Vite's
`react-flow` chunk group keeps the library in its own file.
_Pocket:_ "Lazy demo components keep heavy libraries out of the lesson chunk."

**6. Why is search state in the URL, and why `useDeferredValue`?**
Search text in `?q=` can be shared, survives reload and works with the back button; we use
`replace: true` so every letter is not a history entry. The list filters with the deferred value, so
React updates the input first and re-renders the list at lower priority. The stale list is dimmed so
the user sees it is updating.
_Pocket:_ "URL for shareable state, deferred value for a responsive input."

**7. How does `RenderCounter` count renders without causing renders?**
It keeps the count in a ref and increments it in a `useLayoutEffect` with no dependency array, which
runs after every commit of the component. It writes the number directly into a DOM node instead of
setting state, so measuring never schedules another render. It counts commits, not render calls, so a
render that React throws away is not counted.
_Pocket:_ "Ref plus layout effect plus direct DOM write: measure without re-rendering."

**8. How do the TypeScript lessons prove their claims?**
Each TypeScript lesson has a `TypeChecks` tuple of `Expect<Equal<A, B>>` assertions and
`@ts-expect-error` lines. If a claim in the text were wrong, `pnpm typecheck` would fail. Writing them
found two mistakes in a draft of the mapped-types lesson. The demos model the compiler's steps at runtime,
and a unit test checks the model against the real types for every preset.
_Pocket:_ "Type-level tests turn the lesson text into checked facts."

**9. How is the hub accessible?**
The sidebar is a `nav` with `aria-current` on the active lesson (from `NavLink`). After client-side
navigation, focus moves to the new lesson heading so screen reader users know the page changed. The quiz
uses the disclosure pattern (`aria-expanded`, `aria-controls`), every demo control is a labelled button,
switch or input, code blocks are focusable scroll regions, and the English lesson body has `lang="en"`
inside the Arabic page.
_Pocket:_ "Landmarks, aria-current, focus on navigation, real buttons and labels."

**10. What would you change for a much bigger course?**
Lessons already load on demand: the glob is lazy (one chunk per lesson) and a build plugin extracts a
small index of titles and summaries for the sidebar and search (a test checks it equals the real
lessons). For a much bigger course, search would move to a prebuilt search index, progress would move
to the server for signed-in users, and lesson text could move to MDX with translations per language.
_Pocket:_ "Lazy lessons, an extracted index, server-side progress."

## 6. Try it

1. Add a lesson: create `lessons/react-internals/use-id.lesson.tsx` with `defineLesson`, a small demo
   that renders a labelled input twice, and three questions. It appears in the sidebar with no other change.
2. Remove `key={lesson.id}` in `pages/LessonPage.tsx`, open the memo lesson, flip switches, click "Next
   lesson" and back: see which state leaks. Then put the key back.
3. Make `getSnapshot` in `lib/progress.ts` return `new Set(...)` on every call and open Learn: read the
   React warning, then explain it with the `useSyncExternalStore` lesson.

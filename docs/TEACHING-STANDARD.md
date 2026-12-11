# Teaching standard

Atlas is read by a senior front-end engineer preparing for a technical interview. He understands
English well and wants to explain these ideas out loud. Every file must teach.
Write all comments and lessons in **simple, plain English**: short sentences, no idioms.

## 1. File header (every source file)

```ts
/**
 * WHAT   One or two sentences: what this file is.
 * WHY    The problem it solves in this app.
 * TOPIC  The technology, pattern or principle it shows (e.g. "React Flow: custom nodes", "Strategy pattern").
 * HOW    The key idea in 2-5 short lines.
 * TRADE-OFF  What we gave up, and the alternative we did not choose.
 * SAY IT One sentence the reader can say in an interview.
 * SEE    Related files and the Learn lesson id (e.g. learn/react-internals/reconciliation).
 */
```

Trivial files (re-exports, constants) need only WHAT and TOPIC.

## 2. Function and component comments

Every exported function, hook and component gets a JSDoc block:
- one line on what it does;
- `@example` with a real call;
- a `WHY` line whenever the code does something non-obvious (a memo, a ref, a cleanup, a cast).

Inside the body, comment the **reason**, not the syntax. Good: `// rAF batches many socket messages
into one render`. Bad: `// call requestAnimationFrame`.

Mark common mistakes where they would occur:
`// PITFALL: defining nodeTypes inside the component remounts every node on each render.`

## 3. Feature README (`features/<name>/README.md`)

1. What the feature does (3 lines).
2. A small diagram of its data flow (mermaid).
3. Key decisions, each with the alternative.
4. File map: file -> what to read it for.
5. **Interview questions**: 8 to 12 likely questions, each with a short model answer in simple
   English (4-6 sentences) and a one-line "pocket" version.
6. "Try it": 3 small exercises the reader can do in the code.

## 4. Learn lessons (`features/learn`)

Each lesson is a typed object: `id`, `title`, `track`, `summary`, `explanation` (MDX or JSX),
`demo` (a live interactive component), `sourceLinks` (paths in this repo), `questions` (Q and A).
A lesson must have a working demo the reader can change and observe; text alone is not a lesson.

Tracks and minimum lessons:
- **React internals**: render vs commit; fiber and scheduling; reconciliation and keys; batching;
  `memo`/`useMemo`/`useCallback` and when they do nothing; `useTransition`; `useDeferredValue`;
  Suspense and `use`; error boundaries; `useSyncExternalStore`; refs and effects cleanup; Strict Mode.
- **Advanced TypeScript**: generics and constraints; conditional types and `infer`; mapped types and
  key remapping; template literal types; discriminated unions and exhaustiveness; type guards and
  assertion functions; `unknown` vs `any`; `satisfies`; branded types; typing a generic component.
- **State**: server vs client state; Redux Toolkit; Zustand; Jotai; URL state; derived state; optimistic updates.
- **Performance**: profiling; virtualization; code splitting; workers; canvas vs SVG vs DOM; debounce, throttle, cancel.
- **Patterns**: one lesson per row of the patterns table in ARCHITECTURE.md section 8.
- **SOLID in React**: one lesson per letter, each with a "before" and "after" from this codebase.
- **React Flow**: controlled flow; custom nodes and handles; validation; layout; performance; undo/redo.
- **Design system**: tokens; `cva` variants; Radix and accessibility; RTL; theming.
- **Testing**: the pyramid; RTL queries; MSW; testing async and sockets; Playwright; axe.
- **Real-time**: WebSocket vs SSE vs polling; batching; ordering and gaps; reconnect; conflicts.

Each lesson shows a "View source" link to the real file that uses the idea in the app.

## 5. Honesty rules

- No invented metrics. A performance number appears only if a script in the repo measures it.
- The app says clearly that data is mock data and the back end runs in the browser.
- If a library API is uncertain, read its current docs first. Do not guess.

# Co-pilot (sentence to segment)

## 1. What it does

You write who you want to reach ("Gold customers in Dubai who bought in the last week"). The
co-pilot turns the sentence into the same segment rule tree the builder edits, streams the answer,
checks it with `parseSegment`, and shows the change as a diff. Nothing is applied until you accept.

**It is a local, rule-based parser, not an AI model.** It runs in your browser, uses word lists,
and sends nothing anywhere. The UI says this on every screen where the co-pilot appears.

It lives in two places:

- `/copilot`: accept creates a **draft segment** (POST `/api/segments`) and opens it in the builder.
- The segment editor's **Co-pilot** sheet: accept **replaces the rules** as one undo step.

Both need the `copilot` flag and the `copilot:use` permission (admin and marketer).

## 2. Data flow

```mermaid
flowchart LR
  S[Sentence] --> N["normalizeText (domain)"]
  N --> P["parseCopilotSentence<br/>rules consume words"]
  P -->|notes| E["local engine<br/>async generator"]
  P -->|"tree as JSON"| E
  E -->|"chunks: notes, token, token..."| R["useCopilot reducer<br/>idle / streaming / ready / rejected / stopped / accepted"]
  R -->|finish| G["guard: JSON.parse + parseSegment"]
  G -->|ok| D["DiffView + Accept"]
  G -->|refused| X["Refused box, nothing applied"]
  D -->|"/copilot"| POST["POST /api/segments -> /segments/:id"]
  D -->|editor sheet| EDIT["builder actions.edit (one undo step)"]
```

## 3. Key decisions

- **A rule parser, not an LLM.** The site is static (GitHub Pages); a model would need a server to
  hide its API key. A parser is free, deterministic and testable. _Alternative:_ a server route
  calling a model. The `CopilotEngine` interface is the seam where it would plug in.
- **Stream through an async iterator.** `for await` is the simplest consumer, gives back-pressure
  for free and ends cleanly on abort. _Alternative:_ callbacks or an event emitter (more wiring,
  easy to leak listeners), or RxJS (powerful, heavy for one stream).
- **The answer is untrusted, even from our own parser.** `JSON.parse` returns `unknown`, then
  `parseSegment` (zod shape + `validateSegment` meaning) is the gate. _Alternative:_ trust the
  parser's typed output directly; that would leave no protection when the engine changes.
- **A state machine in `useReducer`.** One `status` field makes illegal states unwritable ("ready"
  without a tree). The reducer also runs the guard, because the guard is pure. _Alternative:_
  several `useState` flags (`loading`, `error`, `result`) that can disagree.
- **Human in the loop with a diff.** A generated change is a proposal. The diff (an LCS over
  readable lines) shows what will change. _Alternative:_ apply at once and rely on Undo; quicker,
  but the user never checks the result.
- **Accept replaces the whole tree.** One clear undo step. _Alternative:_ merge into the current
  tree; hard to explain and to undo.
- **Bad answers on purpose.** "Answer quality" makes the engine cut the JSON or invent an operator,
  so you can see the guard refuse them, as it would refuse a confused model.
- **Honest delay.** The parser needs about a millisecond. The 12 ms pause per token only lets you
  see streaming and the Stop button; tests use 0 ms.

## 4. File map

| File                                                               | Read it for                                                                   |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `packages/domain/src/copilot/normalize.ts`                         | Unicode-aware normalising (Arabic letter forms, digits) and word-edge regexes |
| `packages/domain/src/copilot/lexicon.ts`                           | The word lists, keyed to real catalog values                                  |
| `packages/domain/src/copilot/parse.ts`                             | The parser: rules that consume words, windows, OR clauses, notes              |
| `packages/domain/src/copilot/diff.ts`                              | Tree to lines, and the LCS line diff                                          |
| `packages/domain/src/copilot/tokens.ts`                            | Splitting JSON into stream tokens                                             |
| `engine/types.ts`                                                  | The `CopilotEngine` interface and the chunk union                             |
| `engine/local-engine.ts`                                           | An async generator with a cancellable delay                                   |
| `engine/guard.ts`                                                  | `unknown` -> `Result<SegmentGroup, GuardProblem>`                             |
| `hooks/useCopilot.ts`                                              | Reducer state machine, AbortController, run ids                               |
| `components/CopilotPanel.tsx`                                      | Rendering each state; live status that is not flooded                         |
| `components/DiffView.tsx`                                          | An accessible diff (signs and hidden words, not only colour)                  |
| `pages/CopilotPage.tsx`                                            | Accept as a mutation: POST, invalidate, navigate                              |
| `api.ts`                                                           | Calling the shared API without reaching into the segments feature             |
| `index.ts`                                                         | Manifest, `CopilotPanelLazy` (React.lazy) and `useCopilotAvailable`           |
| `features/segments/routes/SegmentEditorRoute.tsx` (`CopilotSheet`) | Embedding a lazy component from another feature                               |

## 5. Interview questions

**1. How would you stream an LLM answer into a React UI?**
Read the response as a stream (for example `response.body` with a `TextDecoderStream`) and expose
it as an async iterator. A hook consumes it with `for await` and dispatches one action per chunk
to a reducer. Keep the partial text in state and render it; announce only state changes to screen
readers, not every token. Here the local engine plays the model's part behind the same interface.
_Pocket:_ "Async iterator in, reducer actions out, one live announcement per state."

**2. How do you cancel a streaming request, and why do you also need a run id?**
An `AbortController` per request: Stop or a new question calls `abort()`, the engine's pause
rejects with an `AbortError`, and the loop ends. But an old run may still be between two awaits
when the new one starts, so each run gets an id and drops its chunks if it is no longer current.
On unmount the hook aborts too, so nothing dispatches after the component is gone.
_Pocket:_ "Abort stops the work; the run id stops stale results."

**3. Why validate output from your own code?**
Because "our code" can change: tomorrow the engine may be a model that invents a field or an
operator. The answer is parsed from text into `unknown` and must pass the same `parseSegment` gate
as an API body: zod for the shape, `validateSegment` for the meaning. The "Answer quality" option
proves it by sending a cut-off JSON and an unknown operator; both are refused with a clear reason.
_Pocket:_ "Generated output is untrusted input; one shared gate for all of it."

**4. Why a reducer state machine instead of several `useState` calls?**
Flags like `loading`, `error` and `result` can contradict each other. A discriminated union on
`status` lists the only legal states, and each carries just the data it needs (`ready` has a
`root`, `rejected` has a `problem`). The reducer ignores actions that do not fit the current state,
so a late token cannot reopen a finished answer. It is pure, so it is tested without React.
_Pocket:_ "One status field, a union of legal states, a pure reducer."

**5. Rule-based parser or LLM: how do you choose?**
A parser is free, fast, private and deterministic, and every phrase it supports is tested. It only
understands its word lists, so it must report what it did not understand instead of guessing. An
LLM handles far more phrasing but costs money, adds latency, needs a server to hide the key, and
can hallucinate. With a typed AST and a validation gate, you can start with a parser and swap in a
model later behind the same interface.
_Pocket:_ "Parser for predictability, model for coverage; the gate and the interface stay the same."

**6. How does the parser avoid using one word twice?**
Each rule finds its phrases with a regular expression, then "consumes" them by replacing them with
spaces in a masked copy. Positions stay the same, so later steps (attaching "last week" to the
nearest event, splitting on "or") can still compare positions. Order matters: "Kuwait City" is
matched before "Kuwait", consent before events, events before money.
_Pocket:_ "Match, then mask; positions stay, words are used once."

**7. Why show a diff before applying?**
A generated change is a proposal, and people do not read JSON. Each tree becomes readable lines
with a depth, and an LCS diff marks lines as kept, added or removed. Colour is not the only signal:
there is a +/- sign and hidden "Added:"/"Removed:" words for screen readers. In the editor, accept
is a single undo step, so it is easy to go back.
_Pocket:_ "Show a readable diff, apply as one undo step."

**8. How do you embed one feature's UI inside another without coupling them?**
The co-pilot exports from its `index.ts` only a `React.lazy` panel and a `useCopilotAvailable`
hook. The segment editor renders the panel in a Sheet inside `<Suspense>` and decides what accept
means through an `onAccept` callback. The co-pilot code downloads only when the sheet opens, and
neither feature imports the other's private files.
_Pocket:_ "Export a lazy component and a callback contract, not internals."

**9. How do you handle Arabic input in a parser?**
Normalise first: remove diacritics and tatweel, fold alef, ya and ta marbuta forms, turn Arabic
digits into ASCII, and use Unicode-aware word edges (`\p{L}`), because `\b` only knows ASCII
letters. Allow common one-letter prefixes like "و" and "ب" before a word. The notes show the
normalised words, so a user can see what was matched.
_Pocket:_ "Normalise letters and digits, use Unicode word edges, allow prefixes."

**10. How do you keep the screen reader experience good during streaming?**
Do not put the streaming text in a live region, or it is read token by token. Use one
`role="status"` line that changes once per state ("Writing the answer", "Answer checked"), and a
`role="alert"` box when the guard refuses. The scrollable answer box gets `tabIndex=0` so keyboard
users can scroll it.
_Pocket:_ "Announce states, not tokens."

## 6. Try it

1. Add "spent less than" in Arabic to `MONEY_WORDS` in `lexicon.ts`, write a test in
   `copilot.test.ts`, and try it on `/copilot`.
2. Add a third bad answer quality, `unknownField`, that renames the first `field` to `"shoeSize"`.
   Check the guard refuses it with the `unknownField` issue.
3. Write a second `CopilotEngine` that calls `fetch('/api/copilot')` and streams `response.body`;
   add an MSW handler that streams a fixed answer. The panel should work without changes.

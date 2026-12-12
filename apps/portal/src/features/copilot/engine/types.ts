/**
 * WHAT   The co-pilot's engine contract: what any engine (the local parser today, a model later)
 *        must give the UI, and the chunks it streams.
 * WHY    The panel should not care WHERE an answer comes from. One small interface lets us swap
 *        the local parser for a server-side model without touching a single component.
 * TOPIC  Dependency inversion (the UI depends on an interface); async iterators for streaming;
 *        discriminated unions for stream chunks.
 * HOW    `ask` returns an `AsyncIterable<CopilotChunk>`. The UI reads it with `for await`.
 *        First comes one `notes` chunk (what the engine understood), then many `token` chunks
 *        (pieces of the JSON answer, like a model streams text). An `AbortSignal` stops it.
 * TRADE-OFF  An async iterator is simpler than an event emitter or an RxJS stream, and it has
 *        back-pressure for free (the engine waits until the UI asks for the next chunk). It has
 *        one reader only, which is all we need here.
 * SAY IT "The UI depends on a streaming interface, not on the parser, so a real model could
 *        replace it behind the same `for await` loop."
 * SEE    apps/portal/src/features/copilot/engine/local-engine.ts, apps/portal/src/features/copilot/hooks/useCopilot.ts
 */
import type { CopilotNote } from '@atlas/domain/copilot';

/**
 * How good the engine's answer should be. Only the local engine supports the bad ones; they
 * exist so you can SEE the guard reject a bad answer, as it would reject a confused model.
 */
export type AnswerQuality = 'correct' | 'brokenJson' | 'unknownOperator';

export const ANSWER_QUALITIES: readonly AnswerQuality[] = ['correct', 'brokenJson', 'unknownOperator'];

/** One streamed piece of an answer. `kind` is the discriminant. */
export type CopilotChunk =
  | { readonly kind: 'notes'; readonly notes: readonly CopilotNote[] }
  | { readonly kind: 'token'; readonly text: string };

export interface AskOptions {
  readonly quality?: AnswerQuality;
  /** Aborting stops the stream; the iterator then throws an `AbortError`. */
  readonly signal?: AbortSignal;
}

/** Anything that can turn a sentence into a streamed segment answer. */
export interface CopilotEngine {
  /** Shown in the UI, so the user always knows what produced the answer. */
  readonly kind: 'local-parser';
  ask(sentence: string, options?: AskOptions): AsyncIterable<CopilotChunk>;
}

/**
 * WHAT   The local co-pilot engine: runs the rule-based parser in the browser and streams its
 *        answer as JSON tokens through an async generator.
 * WHY    Atlas is a static site, so there is no server to hide a model's API key. The parser
 *        gives a real, honest result; the token stream lets the UI be built exactly as it would
 *        be for a model (partial text, a Stop button, a final check).
 * TOPIC  Async generators (`async function*`); cancellation with `AbortSignal`; simulating
 *        latency without lying about where the answer comes from.
 * HOW    1. `parseCopilotSentence` builds the tree and notes (pure, synchronous, from the domain).
 *        2. Yield the notes first, then the JSON text in small tokens with a short pause each.
 *        3. Each pause listens to the signal, so Stop ends the stream at once.
 *        4. Optional bad answers (cut-off JSON, an unknown operator) show the guard at work.
 * TRADE-OFF  The pause is artificial: the parser takes about a millisecond. We keep it short
 *        (`delayMs`, 0 in tests) and say so in the UI and README, instead of pretending it "thinks".
 * SAY IT "The engine is an async generator: it yields tokens, awaits a cancellable delay, and
 *        stops the moment the AbortSignal fires."
 * SEE    packages/domain/src/copilot/parse.ts, packages/domain/src/copilot/tokens.ts,
 *        apps/portal/src/features/copilot/engine/guard.ts
 */
import { parseCopilotSentence, tokenizeAnswer } from '@atlas/domain/copilot';
import type { AnswerQuality, AskOptions, CopilotChunk, CopilotEngine } from './types.ts';

/**
 * Waits `ms`, or rejects with an `AbortError` as soon as the signal aborts.
 * @example await abortableDelay(20, controller.signal);
 */
export function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError(signal));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError(signal));
    };
    const timer = setTimeout(() => {
      // PITFALL: remove the listener, or every token leaves one behind on a long-lived signal.
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function abortError(signal: AbortSignal | undefined): Error {
  // `signal.reason` is a DOMException named AbortError unless the caller passed its own reason.
  const reason: unknown = signal?.reason;
  return reason instanceof Error ? reason : new DOMException('The co-pilot was stopped.', 'AbortError');
}

/**
 * Turns the correct answer into the requested (possibly bad) answer text.
 * @example answerText(root, 'brokenJson') // '{ "kind": "group", "op": "an'
 */
export function answerText(json: string, quality: AnswerQuality): string {
  switch (quality) {
    case 'correct':
      return json;
    case 'brokenJson':
      // Like a stream that was cut off: the text stops part-way, so JSON.parse fails.
      return json.slice(0, Math.max(1, Math.floor(json.length * 0.6)));
    case 'unknownOperator':
      // Like a model that invents an operator our schema does not have.
      return json.replace(/"operator": "[^"]*"/u, '"operator": "approximately"');
  }
}

export interface LocalEngineOptions {
  /** Pause between tokens, in ms. 0 in tests. */
  readonly delayMs?: number;
}

/**
 * Creates the local engine.
 * @example
 * const engine = createLocalEngine({ delayMs: 12 });
 * for await (const chunk of engine.ask('Gold customers in Dubai')) console.log(chunk);
 */
export function createLocalEngine({ delayMs = 12 }: LocalEngineOptions = {}): CopilotEngine {
  return {
    kind: 'local-parser',
    async *ask(sentence: string, { quality = 'correct', signal }: AskOptions = {}): AsyncGenerator<CopilotChunk> {
      const { root, notes } = parseCopilotSentence(sentence);
      yield { kind: 'notes', notes };
      const text = answerText(JSON.stringify(root, null, 2), quality);
      for (const token of tokenizeAnswer(text)) {
        // WHY check before AND during the pause: with delayMs 0 the pause is skipped.
        if (signal?.aborted) throw abortError(signal);
        if (delayMs > 0) await abortableDelay(delayMs, signal);
        yield { kind: 'token', text: token };
      }
    },
  };
}

/** The engine the app uses. */
export const localEngine = createLocalEngine();

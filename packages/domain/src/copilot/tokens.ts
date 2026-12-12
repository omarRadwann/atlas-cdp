/**
 * WHAT   Cuts the co-pilot's answer text into small tokens, like a language model streams it.
 * WHY    The UI shows the answer arriving piece by piece, so the reader can learn how to build a
 *        streaming UI (async iterator, cancel, partial text) without calling a real model.
 * TOPIC  Streaming output; tokenisation; why partial output must not be trusted.
 * HOW    A regular expression splits JSON text into whitespace, punctuation, and words; long
 *        quoted strings are cut into chunks of a few characters. Joining the tokens gives the
 *        exact original text back (a test checks this).
 * TRADE-OFF  Real model tokens are sub-words from a vocabulary (BPE). Our chunks only look
 *        similar; they exist to drive the UI, not to count cost.
 * SAY IT "A stream is only text until it ends; parse and validate the whole answer, never a part."
 * SEE    apps/portal/src/features/copilot/engine/local-engine.ts
 */

const TOKEN = /\s+|"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/gu;

/** Longest piece of a quoted string sent as one token. */
const CHUNK = 6;

/**
 * Splits text into stream tokens. `tokens.join('') === text` always holds.
 * @example tokenizeAnswer('{"op": "and"}') // ['{', '"op"', ':', ' ', '"and"', '}']
 */
export function tokenizeAnswer(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(TOKEN)) {
    const piece = match[0];
    if (piece.length <= CHUNK) {
      out.push(piece);
      continue;
    }
    for (let i = 0; i < piece.length; i += CHUNK) out.push(piece.slice(i, i + CHUNK));
  }
  return out;
}

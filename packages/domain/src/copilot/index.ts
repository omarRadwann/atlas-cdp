/**
 * WHAT   Public surface of `@atlas/domain/copilot`: the local sentence parser, the answer
 *        tokenizer and the line diff used by the co-pilot.
 * TOPIC  Module design: pure logic in the domain package, UI in the portal feature.
 * HOW    The portal's co-pilot feature imports from here; it then checks every answer with
 *        `parseSegment` from `@atlas/domain/segments`.
 */
export { normalizeText, hasArabic } from './normalize.ts';
export { parseCopilotSentence, fieldLabel, DEFAULT_WINDOW_DAYS, type CopilotNote, type CopilotParse } from './parse.ts';
export { tokenizeAnswer } from './tokens.ts';
export { segmentToLines, diffLines, type SegmentLine, type DiffLine } from './diff.ts';
export type { UnsupportedTopic } from './lexicon.ts';

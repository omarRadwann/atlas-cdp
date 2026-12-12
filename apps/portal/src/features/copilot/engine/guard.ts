/**
 * WHAT   The guard: checks the finished answer text and either returns a trusted rule tree or
 *        says exactly why it was refused.
 * WHY    Generated output is untrusted input, whoever generated it. Nothing reaches the builder
 *        or the server until it is real JSON, has the right shape, and makes sense.
 * TOPIC  Validating untrusted data at a boundary (`unknown` -> narrowed type); zod + semantic
 *        validation through the shared domain function; the Result type.
 * HOW    1. `JSON.parse` inside try/catch (its result is `unknown`, never trusted).
 *        2. `parseSegment` from `@atlas/domain/segments`: zod for the shape, then
 *           `validateSegment` for meaning (known fields, legal operators, value ranges).
 *        3. Return `Result<SegmentGroup, GuardProblem>`; the UI switches on `problem.kind`.
 * TRADE-OFF  We re-check our own parser's output, which is "always" right. That is the point:
 *        the same gate protects us from a future model, a bug, or a hand-edited answer.
 * SAY IT "The co-pilot's answer goes through the same `parseSegment` gate as any API body, so
 *        a hallucinated field or operator can never reach the editor."
 * SEE    packages/domain/src/segments/validate.ts, apps/portal/src/features/copilot/hooks/useCopilot.ts
 */
import type { Result } from '@atlas/domain/core';
import { parseSegment, type SegmentGroup, type SegmentIssue } from '@atlas/domain/segments';

/** Why an answer was refused. */
export type GuardProblem =
  | { readonly kind: 'notJson'; readonly message: string }
  | { readonly kind: 'invalid'; readonly issues: readonly SegmentIssue[] };

/**
 * Checks an answer text.
 * @example
 * const checked = checkAnswer(text);
 * if (checked.ok) apply(checked.value); else show(checked.error);
 */
export function checkAnswer(text: string): Result<SegmentGroup, GuardProblem> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: { kind: 'notJson', message: error instanceof Error ? error.message : String(error) } };
  }
  const parsed = parseSegment(data);
  if (parsed.ok) return parsed;
  return { ok: false, error: { kind: 'invalid', issues: parsed.error } };
}

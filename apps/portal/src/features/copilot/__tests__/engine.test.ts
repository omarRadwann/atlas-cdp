/**
 * WHAT   Unit tests for the co-pilot engine, the guard and the reducer state machine.
 * WHY    These are pure pieces: fast to test without a DOM, and the UI depends on them being right.
 * TOPIC  Testing async iterators (collect with `for await`); testing cancellation; testing a
 *        reducer as a table of transitions.
 * HOW    The engine runs with `delayMs: 0`. Abort is tested with a real `AbortController` and a
 *        small delay, so the stream is stopped part-way.
 * SAY IT "An async generator is tested by draining it; cancellation by aborting mid-stream."
 * SEE    apps/portal/src/features/copilot/engine/local-engine.ts, apps/portal/src/features/copilot/hooks/useCopilot.ts
 */
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../engine/guard.ts';
import { answerText, createLocalEngine } from '../engine/local-engine.ts';
import type { CopilotChunk } from '../engine/types.ts';
import { copilotReducer, initialCopilotState, type CopilotState } from '../hooks/useCopilot.ts';

async function drain(iterable: AsyncIterable<CopilotChunk>): Promise<CopilotChunk[]> {
  const chunks: CopilotChunk[] = [];
  for await (const chunk of iterable) chunks.push(chunk);
  return chunks;
}

const SENTENCE = 'Gold customers in Dubai who bought last week';

describe('local engine', () => {
  it('streams the notes first, then tokens that join into a valid segment', async () => {
    const chunks = await drain(createLocalEngine({ delayMs: 0 }).ask(SENTENCE));
    expect(chunks[0]?.kind).toBe('notes');
    const text = chunks.flatMap((chunk) => (chunk.kind === 'token' ? [chunk.text] : [])).join('');
    expect(chunks.length).toBeGreaterThan(20);
    const checked = checkAnswer(text);
    expect(checked.ok).toBe(true);
    if (checked.ok) expect(checked.value.children).toHaveLength(3);
  });

  it('stops with an AbortError when the signal aborts mid-stream', async () => {
    const controller = new AbortController();
    const seen: CopilotChunk[] = [];
    const run = (async () => {
      for await (const chunk of createLocalEngine({ delayMs: 2 }).ask(SENTENCE, { signal: controller.signal })) {
        seen.push(chunk);
        if (seen.length === 5) controller.abort();
      }
    })();
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
    expect(seen).toHaveLength(5);
  });

  it('makes the requested bad answers, and the guard refuses each one', () => {
    const json = JSON.stringify({ kind: 'group', id: 'g', op: 'and', negate: false, children: [] });
    expect(answerText(json, 'correct')).toBe(json);
    expect(checkAnswer(answerText(json, 'brokenJson'))).toMatchObject({ ok: false, error: { kind: 'notJson' } });
  });
});

describe('guard', () => {
  it('refuses an unknown operator with a domain issue, not a crash', async () => {
    const chunks = await drain(createLocalEngine({ delayMs: 0 }).ask(SENTENCE, { quality: 'unknownOperator' }));
    const text = chunks.flatMap((chunk) => (chunk.kind === 'token' ? [chunk.text] : [])).join('');
    expect(text).toContain('"approximately"');
    const checked = checkAnswer(text);
    expect(checked.ok).toBe(false);
    if (!checked.ok) expect(checked.error.kind).toBe('invalid');
  });

  it('refuses an empty answer (nothing understood)', async () => {
    const chunks = await drain(createLocalEngine({ delayMs: 0 }).ask('hello there'));
    const text = chunks.flatMap((chunk) => (chunk.kind === 'token' ? [chunk.text] : [])).join('');
    const checked = checkAnswer(text);
    expect(checked.ok).toBe(false);
    if (!checked.ok && checked.error.kind === 'invalid') {
      expect(checked.error.issues.map((issue) => issue.code)).toContain('emptyGroup');
    }
  });
});

describe('copilot reducer', () => {
  const streaming = (text: string): CopilotState => ({ status: 'streaming', sentence: 's', text, notes: [] });

  it('moves idle -> streaming -> ready when the answer is valid', async () => {
    const chunks = await drain(createLocalEngine({ delayMs: 0 }).ask(SENTENCE));
    let state = copilotReducer(initialCopilotState, { type: 'start', sentence: SENTENCE });
    for (const chunk of chunks) {
      state = copilotReducer(
        state,
        chunk.kind === 'notes' ? { type: 'notes', notes: chunk.notes } : { type: 'token', text: chunk.text },
      );
    }
    state = copilotReducer(state, { type: 'finish' });
    expect(state.status).toBe('ready');
    expect(copilotReducer(state, { type: 'accept' }).status).toBe('accepted');
  });

  it('moves to rejected when the finished text is not JSON', () => {
    expect(copilotReducer(streaming('{ "kind": "gro'), { type: 'finish' })).toMatchObject({
      status: 'rejected',
      problem: { kind: 'notJson' },
    });
  });

  it('ignores actions that do not fit the state', () => {
    expect(copilotReducer(initialCopilotState, { type: 'token', text: 'x' })).toBe(initialCopilotState);
    expect(copilotReducer(initialCopilotState, { type: 'accept' })).toBe(initialCopilotState);
    const stopped = copilotReducer(streaming('{'), { type: 'stop' });
    expect(stopped.status).toBe('stopped');
    expect(copilotReducer(stopped, { type: 'finish' })).toBe(stopped);
  });
});

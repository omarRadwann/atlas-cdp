/**
 * WHAT   Contract tests for the pipelines mock API: list, create, versioned save (409),
 *        permissions, run validation and live run events over the WebSocket.
 * WHY    The canvas trusts this contract. If a status code or an event shape changes, these
 *        tests fail before the UI does.
 * TOPIC  Testing MSW handlers in Node with real fetch and a real (intercepted) WebSocket.
 */
import { ServerMessageSchema } from '@atlas/domain';
import { RunEventSchema, type Pipeline, type RunEvent } from '@atlas/domain/pipelines';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../db/sessions.ts';
import { resetSettings } from '../db/settings.ts';
import { resetFlags, setFlag } from '../flags/store.ts';
import { server } from '../node.ts';
import { RUN_TIMING, resetRuns } from './runner.ts';
import { resetPipelines } from './store.ts';

const API = 'http://localhost/api';
const analyst = { authorization: `Bearer ${createSession('analyst').token}` };
const marketer = { authorization: `Bearer ${createSession('marketer').token}` };

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

beforeAll(() => {
  resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 });
  RUN_TIMING.stepScale = 0;
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  resetPipelines();
  resetRuns();
  resetFlags();
});
afterAll(() => {
  RUN_TIMING.stepScale = 1;
  server.close();
});

describe('pipelines REST', () => {
  it('lists the seed pipelines and creates a new one from the starter template', async () => {
    const list = await json<unknown[]>(await fetch(`${API}/pipelines`, { headers: analyst }));
    expect(list).toHaveLength(3);
    const res = await fetch(`${API}/pipelines`, {
      method: 'POST',
      headers: analyst,
      body: JSON.stringify({ name: 'Mine', template: 'starter' }),
    });
    expect(res.status).toBe(201);
    const created = await json<Pipeline>(res);
    expect(created.id).toMatch(/^pip_/);
    expect(created.nodes).toHaveLength(4);
  });

  it('lets a marketer read but not write (403)', async () => {
    expect((await fetch(`${API}/pipelines/pip_seed1`, { headers: marketer })).status).toBe(200);
    const res = await fetch(`${API}/pipelines`, {
      method: 'POST',
      headers: marketer,
      body: JSON.stringify({ name: 'x' }),
    });
    expect(res.status).toBe(403);
  });

  it('saves with the right base version and answers 409 for a stale one', async () => {
    const current = await json<Pipeline>(await fetch(`${API}/pipelines/pip_seed1`, { headers: analyst }));
    const body = { name: 'Renamed', nodes: current.nodes, edges: current.edges, baseVersion: current.version };
    const ok = await fetch(`${API}/pipelines/pip_seed1`, {
      method: 'PUT',
      headers: analyst,
      body: JSON.stringify(body),
    });
    expect(ok.status).toBe(200);
    expect((await json<Pipeline>(ok)).version).toBe(current.version + 1);

    const stale = await fetch(`${API}/pipelines/pip_seed1`, {
      method: 'PUT',
      headers: analyst,
      body: JSON.stringify(body),
    });
    expect(stale.status).toBe(409);
    expect(await json<{ code: string }>(stale)).toMatchObject({ code: 'version_conflict' });
  });

  it('refuses to run an invalid pipeline (422) or when the flag is off (403)', async () => {
    const invalid = await fetch(`${API}/pipelines/pip_seed3/run`, { method: 'POST', headers: analyst });
    expect(invalid.status).toBe(422);
    setFlag('pipeline-run', false);
    const off = await fetch(`${API}/pipelines/pip_seed1/run`, { method: 'POST', headers: analyst });
    expect(off.status).toBe(403);
  });
});

describe('pipeline runs', () => {
  it('streams run events on pipeline-run:<id> and keeps the latest state', async () => {
    const socket = new WebSocket('ws://localhost/ws/events');
    const events: RunEvent[] = [];
    const finished = new Promise<void>((resolve, reject) => {
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'subscribe', topics: ['pipeline-run:pip_seed1'] }));
        // Start the run only after the subscribe message was sent.
        void fetch(`${API}/pipelines/pip_seed1/run`, { method: 'POST', headers: analyst }).then((res) => {
          expect(res.status).toBe(202);
        });
      };
      socket.onmessage = (message: MessageEvent) => {
        const parsed = ServerMessageSchema.parse(JSON.parse(String(message.data)));
        if (parsed.type !== 'event') return;
        const event = RunEventSchema.parse(parsed.payload);
        events.push(event);
        if (event.type === 'run-finished') resolve();
      };
      socket.onerror = () => {
        reject(new Error('socket error'));
      };
    });
    await finished;
    socket.close();

    expect(events[0]?.type).toBe('run-started');
    expect(events.filter((e) => e.type === 'node-finished')).toHaveLength(4);
    const latest = await json<{ status: string }>(await fetch(`${API}/pipelines/pip_seed1/run`, { headers: analyst }));
    expect(latest.status).toBe('succeeded');
  });
});

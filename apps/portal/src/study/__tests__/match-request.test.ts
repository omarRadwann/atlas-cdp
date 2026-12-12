/**
 * WHAT   Tests for matching live log entries to RequestNotes.
 * WHY    A wrong match teaches the wrong thing; these cases pin the ranking rules.
 * TOPIC  Unit tests for pattern compilation and ranking.
 */
import { describe, expect, it } from 'vitest';
import { WS_SOCKET_PATH } from '@/shared/api/request-log.ts';
import { findNote, matcherFor, notSeenYet } from '../match-request.ts';
import { httpEntry, note, page, wsEntry } from './fixtures.ts';

const paged = note('GET', '/customers', { matchQuery: ['page'] });
const infinite = note('GET', '/customers', { matchQuery: ['limit'] });
const plainList = note('GET', '/customers');
const detail = note('GET', '/customers/:id');
const facets = note('GET', '/customers/facets');
const consent = note('PATCH', '/customers/:id', { matchBody: ['consent'] });
const tags = note('PATCH', '/customers/:id', { matchBody: ['tags'] });
const customers = page({ id: 'customers', requests: [paged, infinite, plainList, detail, facets, consent, tags] });
const flagsNote = note('GET', '/flags');
const shell = page({ id: 'shell', requests: [flagsNote, note('WS', WS_SOCKET_PATH)] });
const live = page({
  id: 'live',
  requests: [note('WS', 'subscribe'), note('WS', 'event'), note('WS', 'pipeline-run:<id>')],
});
const all = [customers, shell, live];

describe('matcherFor', () => {
  it('matches method and path params, not other methods or deeper paths', () => {
    expect(matcherFor(detail)(httpEntry('GET', '/customers/cus_1'))).not.toBeNull();
    expect(matcherFor(detail)(httpEntry('DELETE', '/customers/cus_1'))).toBeNull();
    expect(matcherFor(detail)(httpEntry('GET', '/customers/cus_1/events'))).toBeNull();
  });
});

describe('findNote', () => {
  it('prefers a static path over a param', () => {
    expect(findNote(httpEntry('GET', '/customers/facets'), customers, all)?.note).toBe(facets);
    expect(findNote(httpEntry('GET', '/customers/cus_9'), customers, all)?.note).toBe(detail);
  });

  it('uses query and body hints to tell apart notes on the same path', () => {
    expect(findNote(httpEntry('GET', '/customers', { queryKeys: ['page', 'tier'] }), customers, all)?.note).toBe(paged);
    expect(findNote(httpEntry('GET', '/customers', { queryKeys: ['limit', 'cursor'] }), customers, all)?.note).toBe(
      infinite,
    );
    expect(findNote(httpEntry('GET', '/customers'), customers, all)?.note).toBe(plainList);
    expect(findNote(httpEntry('PATCH', '/customers/c', { bodyKeys: ['tags'] }), customers, all)?.note).toBe(tags);
    expect(findNote(httpEntry('PATCH', '/customers/c', { bodyKeys: ['consent'] }), customers, all)?.note).toBe(consent);
    expect(findNote(httpEntry('PATCH', '/customers/c', { bodyKeys: ['name'] }), customers, all)).toBeNull();
  });

  it('looks at the current page first, then every page', () => {
    const match = findNote(httpEntry('GET', '/flags'), customers, all);
    expect(match?.note).toBe(flagsNote);
    expect(match?.page.id).toBe('shell');
    const local = page({ id: 'local', requests: [note('GET', '/flags', { explain: 'local' })] });
    expect(findNote(httpEntry('GET', '/flags'), local, [...all, local])?.note.explain).toBe('local');
  });

  it('matches socket entries by status path, message type and topic pattern', () => {
    expect(findNote(wsEntry('open', { direction: 'status', path: WS_SOCKET_PATH }), null, all)?.note.path).toBe(
      WS_SOCKET_PATH,
    );
    expect(findNote(wsEntry('subscribe', { topic: 'events' }), null, all)?.note.path).toBe('subscribe');
    expect(findNote(wsEntry('event', { topic: 'pipeline-run:pip_1' }), null, all)?.note.path).toBe('pipeline-run:<id>');
    expect(findNote(wsEntry('event', { topic: 'events' }), null, all)?.note.path).toBe('event');
    expect(findNote(httpEntry('GET', '/nothing'), null, all)).toBeNull();
  });
});

describe('notSeenYet', () => {
  it('lists the HTTP notes of a page that no entry matched', () => {
    const missing = notSeenYet(customers, [
      httpEntry('GET', '/customers', { queryKeys: ['page'] }),
      httpEntry('GET', '/customers/facets'),
    ]);
    expect(missing).not.toContain(paged);
    expect(missing).not.toContain(facets);
    expect(missing).toContain(detail);
    expect(notSeenYet(live, [])).toEqual([]); // socket notes are shown by counters instead
  });
});

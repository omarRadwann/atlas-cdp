/**
 * WHAT   Test fixtures: small made-up StudyPages and log entries for the Study unit tests.
 * TOPIC  Test data builders.
 * WHY    The real content files are written by other people and change; unit tests use fixtures so
 *        they test the matching logic, not the content.
 */
import type { HttpLogEntry, WsLogEntry } from '@/shared/api/request-log.ts';
import type { RequestNote, StudyPage } from '../content/types.ts';

/** A note with filler text. @example note('GET', '/customers') */
export function note(method: RequestNote['method'], path: string, extra: Partial<RequestNote> = {}): RequestNote {
  return {
    method,
    path,
    when: `when ${method} ${path}`,
    permission: null,
    sends: 'nothing',
    returns: 'something',
    cache: 'none',
    explain: `explain ${method} ${path}`,
    ...extra,
  };
}

/** A page with empty lists by default. @example page({ id: 'customers', routes: ['/customers'] }) */
export function page(partial: Partial<StudyPage> & { id: string }): StudyPage {
  return {
    chapter: 1,
    title: partial.id,
    routes: [],
    summary: 'summary',
    screen: [],
    tryIt: [],
    requests: [],
    state: [],
    flows: [],
    patterns: [],
    roles: [],
    tests: [],
    sayIt: [],
    files: [],
    walkthrough: 'docs/walkthrough/00-START-HERE.md',
    ...partial,
  };
}

/** A finished HTTP log entry. @example httpEntry('GET', '/customers', { queryKeys: ['page'] }) */
export function httpEntry(
  method: HttpLogEntry['method'],
  path: string,
  extra: Partial<HttpLogEntry> = {},
): HttpLogEntry {
  return {
    kind: 'http',
    id: 1,
    method,
    path,
    query: '',
    queryKeys: [],
    bodyKeys: [],
    startedAt: 0,
    outcome: 'ok',
    status: 200,
    ok: true,
    aborted: false,
    durationMs: 10,
    requestPreview: null,
    responsePreview: null,
    errorCode: null,
    errorMessage: null,
    page: null,
    ...extra,
  };
}

/** A WebSocket log entry. @example wsEntry('subscribe', { topic: 'events' }) */
export function wsEntry(type: string, extra: Partial<WsLogEntry> = {}): WsLogEntry {
  return {
    kind: 'ws',
    id: 1,
    direction: 'out',
    type,
    path: type,
    topic: null,
    startedAt: 0,
    preview: null,
    delivered: true,
    page: null,
    ...extra,
  };
}

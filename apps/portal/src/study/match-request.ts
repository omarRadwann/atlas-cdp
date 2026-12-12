/**
 * WHAT   Matches a live log entry (an HTTP request or a socket message) to the RequestNote that
 *        explains it.
 * WHY    The Requests tab shows, next to each real call, why it was sent, what it returns and how
 *        it is cached. The notes are written with patterns ('/customers/:id'), the log has real
 *        paths ('/customers/cus_000042').
 * TOPIC  Compiling route patterns to regular expressions; ranking candidate matches.
 * HOW    HTTP: a note matches when the method is equal, the path pattern matches (`:param` = one
 *        segment), every `matchQuery` name is in the query and every `matchBody` key is in the
 *        body. Score = satisfied hints x 100 + static segments, so the note with more hints wins
 *        (paged vs infinite list) and then the more specific path ('/customers/facets' beats
 *        '/customers/:id').
 *        WS: '/ws/events' matches socket status entries (open, closed, reconnecting); a message
 *        type ('subscribe', 'snapshot') matches that type; a topic pattern ('pipeline-run:<id>',
 *        `<x>` = anything) matches the topic and scores higher than a type.
 *        `findNote` tries the current page's notes first, then every page.
 *        Compiled matchers are cached per note object (WeakMap), so each note compiles once.
 * TRADE-OFF  A note without hints that shares a path with hinted notes still matches; the hinted
 *        note wins only when its hints are present. That is what we want: the most precise
 *        explanation available.
 * SAY IT "Patterns compile to regexes once; the best match is ranked by hints, then by specificity."
 * SEE    apps/portal/src/shared/api/request-log.ts, apps/portal/src/study/__tests__/match-request.test.ts
 */
import { WS_SOCKET_PATH, type LogEntry } from '@/shared/api/request-log.ts';
import type { RequestNote, StudyPage } from './content/types.ts';

/** Returns a score when the entry matches, or null. Higher is better. */
export type NoteMatcher = (entry: LogEntry) => number | null;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** '/customers/:id' -> /^\/customers\/[^/]+$/ */
function compileHttpPath(path: string): { regex: RegExp; statics: number } {
  const clean = (path.split('?')[0] ?? '').replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);
  let statics = 0;
  const source = parts
    .map((part) => {
      if (part.startsWith(':')) return '[^/]+';
      if (part === '*') return '.*';
      statics++;
      return escapeRegExp(part);
    })
    .join('/');
  return { regex: new RegExp(`^/${source}/?$`), statics };
}

/** 'pipeline-run:<id>' -> /^pipeline-run:.+$/ */
function compileTopic(path: string): RegExp {
  const source = path
    .split(/(<[^>]+>)/)
    .map((part) => (/^<[^>]+>$/.test(part) ? '.+' : escapeRegExp(part)))
    .join('');
  return new RegExp(`^${source}$`);
}

function compile(note: RequestNote): NoteMatcher {
  if (note.method === 'WS') {
    if (note.path === WS_SOCKET_PATH) {
      return (entry) => (entry.kind === 'ws' && entry.path === WS_SOCKET_PATH ? 1 : null);
    }
    const topic = compileTopic(note.path);
    return (entry) => {
      if (entry.kind !== 'ws') return null;
      const topics = entry.topic ? entry.topic.split(', ') : [];
      if (topics.some((t) => topic.test(t))) return 2;
      return entry.type === note.path ? 1 : null;
    };
  }
  const { regex, statics } = compileHttpPath(note.path);
  const query = note.matchQuery ?? [];
  const body = note.matchBody ?? [];
  return (entry) => {
    if (entry.kind !== 'http' || entry.method !== note.method || !regex.test(entry.path)) return null;
    if (!query.every((key) => entry.queryKeys.includes(key))) return null;
    if (!body.every((key) => entry.bodyKeys.includes(key))) return null;
    return (query.length + body.length) * 100 + statics;
  };
}

const cache = new WeakMap<RequestNote, NoteMatcher>();

/**
 * The (cached) matcher for one note.
 * @example matcherFor({ method: 'GET', path: '/customers/:id', ... })(entry) // 2 or null
 */
export function matcherFor(note: RequestNote): NoteMatcher {
  let matcher = cache.get(note);
  if (!matcher) {
    matcher = compile(note);
    cache.set(note, matcher);
  }
  return matcher;
}

export interface NoteMatch {
  readonly note: RequestNote;
  readonly page: StudyPage;
}

function best(entry: LogEntry, pages: readonly StudyPage[]): NoteMatch | null {
  let found: NoteMatch | null = null;
  let top = -1;
  for (const page of pages) {
    for (const note of page.requests) {
      const score = matcherFor(note)(entry);
      if (score !== null && score > top) {
        top = score;
        found = { note, page };
      }
    }
  }
  return found;
}

/**
 * The note that explains an entry: the current page first, then every page.
 * @example findNote(entry, customersPage, studyPages)?.note.explain
 */
export function findNote(
  entry: LogEntry,
  currentPage: StudyPage | null,
  allPages: readonly StudyPage[],
): NoteMatch | null {
  if (currentPage) {
    const local = best(entry, [currentPage]);
    if (local) return local;
  }
  return best(entry, allPages);
}

/**
 * Notes of a page that no log entry has matched yet ("Not seen yet"). HTTP notes only: socket
 * messages are shown by their counters.
 * @example notSeenYet(customersPage, entries).map((n) => n.path)
 */
export function notSeenYet(page: StudyPage, entries: readonly LogEntry[]): RequestNote[] {
  const seen = new Set<RequestNote>();
  for (const entry of entries) {
    if (entry.kind !== 'http') continue;
    const match = best(entry, [page]);
    if (match) seen.add(match.note);
  }
  return page.requests.filter((note) => note.method !== 'WS' && !seen.has(note));
}

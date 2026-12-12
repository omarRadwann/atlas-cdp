/**
 * WHAT   The "Requests" tab: the live request log, each entry with its explanation, plus the
 *        page's expected requests that have not been seen yet.
 * WHY    Seeing a request appear the moment you click, next to "why it was sent, what it returns
 *        and how it is cached", teaches the data flow faster than the Network tab.
 * TOPIC  `useSyncExternalStore` over a non-React store; rendering a capped list; polling cheap
 *        counters instead of subscribing to a 500-per-second stream; disclosure buttons.
 * HOW    - Entries come from the RequestLog (newest first). Filters: this page or all, API or
 *          WebSocket. Only the newest 100 matches are rendered, so the list stays fast.
 *        - "This page" = recorded while on this URL, or explained by one of this page's notes.
 *        - Clicking an entry expands it: the matched note (current page first, then any page)
 *          and the request and response previews.
 *        - Socket `event` messages are counted, not listed; the counters are read once a second.
 * TRADE-OFF  A cap (100) instead of a virtual list: simpler, and older entries are rarely useful.
 * SAY IT "The log is an external store; the panel subscribes with useSyncExternalStore and renders a capped list."
 * SEE    apps/portal/src/shared/api/request-log.ts, apps/portal/src/study/match-request.ts
 */
import { Badge, Button, cn } from '@atlas/ui';
import { ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useRequestLog } from '@/shared/api/clients-context.ts';
import type { LogEntry, RequestLog, WsCounters } from '@/shared/api/request-log.ts';
import type { RequestNote, StudyPage } from '../content/types.ts';
import { findNote, matcherFor, notSeenYet, type NoteMatch } from '../match-request.ts';

/** How many entries we render at most. */
const MAX_RENDERED = 100;

const EMPTY: readonly LogEntry[] = [];
const noopSubscribe = () => () => undefined;

type Scope = 'page' | 'all';
type Kind = 'all' | 'http' | 'ws';

function statusTone(entry: LogEntry): 'success' | 'warning' | 'danger' | 'neutral' | 'primary' {
  if (entry.kind === 'ws') return entry.delivered ? 'primary' : 'neutral';
  if (entry.aborted || entry.outcome === 'pending') return 'neutral';
  if (entry.status === null) return 'danger';
  if (entry.status >= 500) return 'danger';
  if (entry.status >= 400) return 'warning';
  return entry.outcome === 'validation' ? 'danger' : 'success';
}

function timeOf(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-GB', { hour12: false });
}

function NoteDetails({ match, currentPage }: { match: NoteMatch; currentPage: StudyPage | null }) {
  const { t } = useTranslation();
  const { note, page } = match;
  const rows: [string, string][] = [
    [t('study.requests.when'), note.when],
    [t('study.requests.permission'), note.permission ?? t('study.requests.none')],
    [t('study.requests.sends'), note.sends],
    [t('study.requests.returns'), note.returns],
    [t('study.requests.cache'), note.cache],
  ];
  return (
    <div className="grid gap-2">
      <p className="text-sm" lang="en" dir="ltr">
        {note.explain}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-medium text-muted-foreground">{label}</dt>
            <dd className="break-words" lang="en" dir="ltr">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {currentPage?.id !== page.id ? (
        <p className="text-xs text-muted-foreground">{t('study.requests.fromPage', { title: page.title })}</p>
      ) : null}
    </div>
  );
}

function Preview({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return (
    <div className="grid gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <pre dir="ltr" className="max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap break-all">
        {text}
      </pre>
    </div>
  );
}

function EntryRow({
  entry,
  match,
  currentPage,
  expanded,
  onToggle,
}: {
  entry: LogEntry;
  match: NoteMatch | null;
  currentPage: StudyPage | null;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const detailsId = `study-entry-${entry.id}`;
  const method = entry.kind === 'http' ? entry.method : 'WS';
  const label =
    entry.kind === 'http'
      ? `${entry.path}${entry.query ? `?${entry.query}` : ''}`
      : `${entry.direction === 'out' ? '→' : entry.direction === 'in' ? '←' : '•'} ${entry.type}${entry.topic ? ` ${entry.topic}` : ''}`;
  let status: string;
  if (entry.kind === 'ws') status = entry.delivered ? entry.direction : t('study.requests.dropped');
  else if (entry.aborted) status = t('study.requests.aborted');
  else if (entry.outcome === 'pending') status = t('study.requests.pending');
  else status = entry.status === null ? entry.outcome : String(entry.status);

  return (
    <li className="border-b">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? detailsId : undefined}
        onClick={onToggle}
        className="grid w-full grid-cols-[auto_auto_1fr_auto] items-center gap-2 px-1 py-1.5 text-start text-xs hover:bg-muted"
      >
        <ChevronRight
          aria-hidden
          className={cn('size-3 transition-transform rtl:-scale-x-100', expanded && 'rotate-90')}
        />
        <Badge tone="outline" className="font-mono">
          {method}
        </Badge>
        <span className="truncate text-start font-mono" dir="ltr" title={label}>
          {label}
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Badge tone={statusTone(entry)}>{status}</Badge>
          {entry.kind === 'http' && entry.durationMs !== null ? (
            <span className="text-muted-foreground">{entry.durationMs} ms</span>
          ) : null}
          <span className="text-muted-foreground">{timeOf(entry.startedAt)}</span>
        </span>
      </button>
      {expanded ? (
        <div id={detailsId} className="grid gap-3 px-2 pb-3">
          {match ? (
            <NoteDetails match={match} currentPage={currentPage} />
          ) : (
            <p className="text-sm text-muted-foreground">{t('study.requests.noMatch')}</p>
          )}
          {entry.kind === 'http' ? (
            <>
              {entry.errorMessage ? (
                <p className="text-xs">
                  <span className="font-medium">{t('study.requests.error')}:</span> {entry.errorCode} —{' '}
                  {entry.errorMessage}
                </p>
              ) : null}
              <Preview label={t('study.requests.requestBody')} text={entry.requestPreview} />
              <Preview label={t('study.requests.responseBody')} text={entry.responsePreview} />
            </>
          ) : (
            <Preview label={t('study.requests.message')} text={entry.preview} />
          )}
        </div>
      ) : null}
    </li>
  );
}

/** Reads the socket counters about once a second while mounted. */
function useWsCounters(log: RequestLog | null): WsCounters | null {
  const [counters, setCounters] = useState<WsCounters | null>(() => log?.getWsCounters() ?? null);
  useEffect(() => {
    if (!log) return;
    // WHY polling: events can arrive 500 times a second; one read per second costs nothing.
    const timer = setInterval(() => {
      setCounters(log.getWsCounters());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [log]);
  return counters;
}

function Toggle<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-sm px-2 py-0.5 text-xs',
            value === option.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export interface RequestsTabProps {
  page: StudyPage | null;
  pages: readonly StudyPage[];
  /** Router pathname (without base), to filter "This page". */
  pathname: string;
}

/**
 * The live request log tab.
 * @example <RequestsTab page={page} pages={studyPages} pathname="/customers" />
 */
export function RequestsTab({ page, pages, pathname }: RequestsTabProps) {
  const { t } = useTranslation();
  const log = useRequestLog();
  const entries = useSyncExternalStore(log?.subscribe ?? noopSubscribe, log?.getSnapshot ?? (() => EMPTY));
  const counters = useWsCounters(log);
  const [scope, setScope] = useState<Scope>('page');
  const [kind, setKind] = useState<Kind>('all');
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());

  const filtered = useMemo(() => {
    const onPage = (entry: LogEntry) =>
      entry.page === pathname || (page?.requests.some((note) => matcherFor(note)(entry) !== null) ?? false);
    return entries.filter((entry) => (kind === 'all' || entry.kind === kind) && (scope === 'all' || onPage(entry)));
  }, [entries, kind, scope, page, pathname]);
  const shown = filtered.slice(0, MAX_RENDERED);
  const missing: RequestNote[] = useMemo(() => (page ? notSeenYet(page, entries) : []), [page, entries]);

  const toggle = (id: number) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Toggle
          label={t('study.requests.scope')}
          value={scope}
          onChange={setScope}
          options={[
            { value: 'page', label: t('study.requests.scopePage') },
            { value: 'all', label: t('study.requests.scopeAll') },
          ]}
        />
        <Toggle
          label={t('study.requests.type')}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: t('study.requests.typeAll') },
            { value: 'http', label: t('study.requests.typeApi') },
            { value: 'ws', label: t('study.requests.typeWs') },
          ]}
        />
        <Button variant="outline" size="sm" className="ms-auto" onClick={() => log?.clear()}>
          {t('study.requests.clear')}
        </Button>
      </div>

      {page?.requests.some((note) => note.method !== 'WS') ? (
        <div className="rounded-md border p-2 text-xs">
          <p className="font-medium">{t('study.requests.notSeen')}</p>
          {missing.length === 0 ? (
            <p className="text-muted-foreground">{t('study.requests.allSeen')}</p>
          ) : (
            <ul className="mt-1 grid gap-1" lang="en" dir="ltr">
              {missing.map((note) => (
                <li key={`${note.method} ${note.path} ${note.when}`}>
                  <code className="font-mono">
                    {note.method} {note.path}
                  </code>{' '}
                  <span className="text-muted-foreground">— {note.when}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {counters && (counters.topics.length > 0 || counters.pings > 0) ? (
        <div className="rounded-md border p-2 text-xs">
          <p className="font-medium">{t('study.requests.liveCounters')}</p>
          <ul className="mt-1 grid gap-1">
            {counters.topics.map((topic) => {
              const match = findNote(
                {
                  kind: 'ws',
                  id: 0,
                  direction: 'in',
                  type: 'event',
                  path: 'event',
                  topic: topic.topic,
                  startedAt: topic.lastAt,
                  preview: null,
                  delivered: true,
                  page: null,
                },
                page,
                pages,
              );
              return (
                <li key={topic.topic}>
                  {t('study.requests.events', { count: topic.count, topic: topic.topic })}
                  {match ? (
                    <span className="block text-muted-foreground" lang="en" dir="ltr">
                      {match.note.explain}
                    </span>
                  ) : null}
                </li>
              );
            })}
            <li className="text-muted-foreground">
              {t('study.requests.pings', { pings: counters.pings, pongs: counters.pongs })}
            </li>
          </ul>
        </div>
      ) : null}

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('study.requests.empty')}</p>
      ) : (
        <ul aria-label={t('study.requests.listLabel')} className="grid">
          {shown.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              match={expanded.has(entry.id) ? findNote(entry, page, pages) : null}
              currentPage={page}
              expanded={expanded.has(entry.id)}
              onToggle={() => toggle(entry.id)}
            />
          ))}
        </ul>
      )}
      {filtered.length > MAX_RENDERED ? (
        <p className="text-xs text-muted-foreground">
          {t('study.requests.showing', { shown: MAX_RENDERED, total: filtered.length })}
        </p>
      ) : null}
    </div>
  );
}

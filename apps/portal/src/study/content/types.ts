/**
 * WHAT   The shape of the Study panel's content: one `StudyPage` per screen of the app.
 * WHY    The panel shows short, scannable cards for the page you are on, and explains each live
 *        API call as it happens. Typed data (not Markdown) lets the panel pick the right page for
 *        the current route, match live requests to their explanation, and lets a test check that
 *        every route, file and request in the content really exists.
 * TOPIC  Content as typed data; discriminated string unions; readonly arrays.
 * HOW    Each file in `study/content/` (except this one) exports `pages: readonly StudyPage[]`.
 *        The registry finds them with `import.meta.glob` and picks a page by matching
 *        `routes` against the current path (most specific first).
 * TRADE-OFF  Text lives in TypeScript, not Markdown, so it is a little harder to write, but the
 *        compiler and tests keep it honest as the code changes.
 * SAY IT "The study content is typed data, so a test fails if it points at a file or route that
 *        no longer exists."
 * SEE    docs/walkthrough/00-START-HERE.md (the long form of the same content)
 */

/** Where a piece of state lives. */
export type StateHome =
  | 'url'
  | 'tanstack-query'
  | 'redux'
  | 'zustand'
  | 'local-state'
  | 'ref'
  | 'local-storage'
  | 'dom'
  | 'external-store'
  | 'server'
  /** Computed from other state on each render (useMemo or a selector), never stored. */
  | 'derived'
  /** A module-level constant or cache, outside React (loaded once with the file). */
  | 'module';

export type Role = 'admin' | 'marketer' | 'analyst' | 'viewer';

/** HTTP methods, plus `WS` for a WebSocket message on `/ws/events`. */
export type StudyMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'WS';

/** One region of the screen and the component that draws it. */
export interface ScreenPart {
  /** What the user sees, in plain words. @example 'Filter bar' */
  readonly name: string;
  /** The React component. @example 'CustomerFilters' */
  readonly component: string;
  /** Repo-relative file path. @example 'apps/portal/src/features/customers/components/CustomerFilters.tsx' */
  readonly file: string;
  /** One short line: what it does or why it matters. */
  readonly note: string;
}

/** One step to click while reading. The panel shows a checkbox per step and saves progress. */
export interface TryStep {
  /** Stable id, unique inside the page. @example 'filter-gold' */
  readonly id: string;
  /** What to do. @example 'Pick Tier = Gold in the filter bar.' */
  readonly action: string;
  /** What to notice. @example 'The URL gets ?tier=gold and one GET /customers is sent.' */
  readonly notice: string;
}

/**
 * One back-end call this page makes. The live log matches real requests to these by method and
 * `path`, so `path` must be the API path WITHOUT the `/atlas-cdp/api` prefix and with `:params`.
 * For `WS`, `path` is the message type or topic, e.g. 'subscribe' or 'pipeline-run:<id>';
 * use '/ws/events' for the socket itself (open, close, reconnect).
 * When two notes share method + path (paged vs infinite list), `matchQuery` / `matchBody` tell
 * them apart; a note with more matching hints wins.
 */
export interface RequestNote {
  readonly method: StudyMethod;
  /** @example '/customers/:id' */
  readonly path: string;
  /** Query parameter NAMES that must be present. @example ['cursor'] or ['page'] */
  readonly matchQuery?: readonly string[];
  /** Top-level JSON body keys that must be present. @example ['consent'] */
  readonly matchBody?: readonly string[];
  /** The user action or moment that sends it. */
  readonly when: string;
  /** The permission the mock server checks, or `null` for public endpoints. */
  readonly permission: string | null;
  /** What we send, one short line. */
  readonly sends: string;
  /** What comes back, one short line. */
  readonly returns: string;
  /** Query key and cache rule, or how the result is stored. @example "['customers','detail',id], staleTime 30 s" */
  readonly cache: string;
  /** Why it works this way: 1–2 plain sentences (optimistic update, abort, 409...). */
  readonly explain: string;
}

/** One piece of state and where it lives. */
export interface StateNote {
  readonly what: string;
  readonly home: StateHome;
  readonly why: string;
}

/** A named flow, as numbered steps (user action → hook → request → handler → cache → render). */
export interface FlowNote {
  readonly title: string;
  readonly steps: readonly string[];
}

/** A pattern or best practice the code really uses here. */
export interface PatternNote {
  /** @example 'Optimistic update with rollback' */
  readonly name: string;
  /** Repo-relative file path where it is used. */
  readonly file: string;
  /** One line: why it is used here. */
  readonly why: string;
}

export interface RoleNote {
  readonly role: Role;
  /** What this role sees or can do on this page. */
  readonly sees: string;
}

/** An edge case to try like a tester. */
export interface TestNote {
  readonly action: string;
  readonly expect: string;
}

/** A question an interviewer may ask about this page, with a short answer to say out loud. */
export interface SayIt {
  readonly question: string;
  /** 1–3 sentences, plain English. */
  readonly answer: string;
}

export interface FileRef {
  /** Repo-relative file path. */
  readonly path: string;
  readonly why: string;
}

export interface StudyPage {
  /** Unique id. @example 'customer-360' */
  readonly id: string;
  /** Walkthrough chapter number (0 = overview). */
  readonly chapter: number;
  readonly title: string;
  /**
   * React Router patterns WITHOUT the `/atlas-cdp` base, e.g. '/customers/:customerId'.
   * The registry tries more specific patterns first ('/identity/sample' before '/identity/:customerId').
   * The overview page uses `[]` and is the fallback.
   */
  readonly routes: readonly string[];
  /** 2–3 plain sentences: what this page is for, in a CDP. */
  readonly summary: string;
  readonly screen: readonly ScreenPart[];
  readonly tryIt: readonly TryStep[];
  readonly requests: readonly RequestNote[];
  readonly state: readonly StateNote[];
  readonly flows: readonly FlowNote[];
  readonly patterns: readonly PatternNote[];
  readonly roles: readonly RoleNote[];
  readonly tests: readonly TestNote[];
  readonly sayIt: readonly SayIt[];
  /** The 3–5 files to open first, in reading order. */
  readonly files: readonly FileRef[];
  /** Repo-relative path of the long chapter. @example 'docs/walkthrough/02-customers.md' */
  readonly walkthrough: string;
}

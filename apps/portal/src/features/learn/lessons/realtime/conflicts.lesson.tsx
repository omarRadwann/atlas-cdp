/**
 * WHAT   Lesson: edit conflicts. Two editors save the same record; compare last write wins,
 *        optimistic concurrency (version + 409) and a field-level merge.
 * WHY    Two tabs, two people or an autosave plus a manual save can edit the same thing. A server
 *        that just accepts every save silently throws away someone's work (a "lost update").
 * TOPIC  Real-time: concurrency control; HTTP 409, ETag / If-Match, version numbers, three-way merge, CRDT and OT.
 * HOW    Every record has a `version`. The client sends the version it loaded. The server compares it
 *        with the current version: equal means save and add one; different means reject with 409.
 *        The demo keeps a fake server, "Tab A" and "Tab B", and one pure `reducer` for the rules.
 * TRADE-OFF  Last write wins is simplest but loses data. Optimistic concurrency never loses data but asks
 *        the user to decide. A merge asks less often but only works when the changes do not collide.
 * SAY IT "Send the version you loaded; if the server has a newer one, answer 409 and let the user choose."
 * SEE    packages/domain/src/core/api-error.ts, packages/mock-server/src/segments/handlers.ts,
 *        apps/portal/src/features/segments/hooks/useAutosave.ts, apps/portal/src/features/pipelines/hooks/useAutosave.ts,
 *        learn/state/optimistic-updates, learn/realtime/ordering-and-gaps
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { apiErrorMessage, type ApiError } from '@atlas/domain';
import { Badge, Button, Input, Label, Select } from '@atlas/ui';
import { useReducer } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

type Strategy = 'lww' | 'optimistic' | 'merge';
type TabId = 'A' | 'B';
type Field = 'name' | 'description';

const FIELDS: readonly Field[] = ['name', 'description'];
const TAB_IDS: readonly TabId[] = ['A', 'B'];

interface Doc {
  readonly name: string;
  readonly description: string;
  readonly version: number;
}

interface TabState {
  /** The server record this tab loaded. Its `version` is what the tab sends back when it saves. */
  readonly base: Doc;
  readonly name: string;
  readonly description: string;
  /** Set after a 409: the newer server record that the user must decide about. */
  readonly conflict: Doc | null;
}

interface State {
  readonly strategy: Strategy;
  readonly server: Doc;
  readonly tabs: Readonly<Record<TabId, TabState>>;
  readonly log: readonly string[];
  readonly lostUpdates: number;
  readonly conflicts: number;
}

type Action =
  | { readonly type: 'edit'; readonly tab: TabId; readonly field: Field; readonly value: string }
  | { readonly type: 'save'; readonly tab: TabId }
  | { readonly type: 'keepMine'; readonly tab: TabId }
  | { readonly type: 'takeTheirs'; readonly tab: TabId }
  | { readonly type: 'reload'; readonly tab: TabId }
  | { readonly type: 'strategy'; readonly strategy: Strategy }
  | { readonly type: 'reset' };

const START_DOC: Doc = { name: 'High-value customers', description: 'Spent over 500 in the last 90 days', version: 1 };

function freshTab(doc: Doc): TabState {
  return { base: doc, name: doc.name, description: doc.description, conflict: null };
}

function initialState(strategy: Strategy): State {
  return {
    strategy,
    server: START_DOC,
    tabs: { A: freshTab(START_DOC), B: freshTab(START_DOC) },
    log: ['Both tabs loaded version 1 of the segment.'],
    lostUpdates: 0,
    conflicts: 0,
  };
}

const STRATEGIES: readonly { readonly value: Strategy; readonly label: string }[] = [
  { value: 'lww', label: 'Last write wins' },
  { value: 'optimistic', label: 'Optimistic concurrency (version + 409)' },
  { value: 'merge', label: 'Field-level merge' },
];

/** The 409 body, as the app's own ApiError type. The mock server's segment and pipeline PUT handlers answer with this code. */
const CONFLICT_ERROR: ApiError = {
  kind: 'http',
  status: 409,
  code: 'version_conflict',
  message: 'The segment changed since you loaded it.',
};

function describeDoc(doc: Doc): string {
  return `v${doc.version} name="${doc.name}", description="${doc.description}"`;
}

/**
 * Three-way merge of one record: `base` is what the editor loaded, `mine` its draft, `theirs` the server now.
 * A field changed on one side only is taken from that side. A field changed on both sides to different
 * values is a clash.
 * @example mergeDocs(base, { name: 'X', description: base.description }, server, false).clashes; // []
 */
function mergeDocs(
  base: Doc,
  mine: Pick<Doc, Field>,
  theirs: Doc,
  preferMine: boolean,
): { merged: Pick<Doc, Field>; clashes: Field[] } {
  const merged = { name: theirs.name, description: theirs.description };
  const clashes: Field[] = [];
  for (const field of FIELDS) {
    const mineChanged = mine[field] !== base[field];
    const theirsChanged = theirs[field] !== base[field];
    if (mineChanged && theirsChanged && mine[field] !== theirs[field]) {
      clashes.push(field);
      if (preferMine) merged[field] = mine[field];
    } else if (mineChanged) {
      merged[field] = mine[field];
    }
  }
  return { merged, clashes };
}

function withLog(state: State, line: string): State {
  return { ...state, log: [...state.log, line].slice(-60) };
}

function setTab(state: State, id: TabId, tab: TabState): State {
  return { ...state, tabs: { ...state.tabs, [id]: tab } };
}

/** Writes a new version on the server and updates the saving tab to match. */
function commit(state: State, id: TabId, next: Pick<Doc, Field>, line: string): State {
  const server: Doc = { ...next, version: state.server.version + 1 };
  return withLog(setTab({ ...state, server }, id, freshTab(server)), line);
}

/** The server rules for one save request. Pure, so Strict Mode can run it twice safely. */
function save(state: State, id: TabId): State {
  const tab = state.tabs[id];
  const mine = { name: tab.name, description: tab.description };
  const who = `Tab ${id}`;
  const stale = tab.base.version !== state.server.version;

  if (state.strategy === 'lww') {
    // WHY no check: the server just stores the request. Whatever changed since `base` is gone.
    const lost = FIELDS.filter((f) => stale && state.server[f] !== tab.base[f] && state.server[f] !== mine[f]);
    const saved = commit(state, id, mine, `${who} PUT (no version check): saved as v${state.server.version + 1}.`);
    if (lost.length === 0) return saved;
    const detail = lost.map((f) => `${f} "${state.server[f]}"`).join(' and ');
    return withLog(
      { ...saved, lostUpdates: saved.lostUpdates + 1 },
      `LOST UPDATE: the other tab's ${detail} was overwritten, and nobody was told.`,
    );
  }

  if (!stale) {
    return commit(
      state,
      id,
      mine,
      `${who} PUT If-Match v${tab.base.version}: OK, saved as v${state.server.version + 1}.`,
    );
  }

  if (state.strategy === 'merge') {
    const { merged, clashes } = mergeDocs(tab.base, mine, state.server, false);
    if (clashes.length === 0) {
      return commit(
        state,
        id,
        merged,
        `${who} PUT If-Match v${tab.base.version}: server is at v${state.server.version}, but the changes do not touch the same fields. MERGED, saved as v${state.server.version + 1}.`,
      );
    }
    return withLog(
      setTab({ ...state, conflicts: state.conflicts + 1 }, id, { ...tab, conflict: state.server }),
      `${who} PUT If-Match v${tab.base.version}: both tabs changed ${clashes.join(' and ')}. ${apiErrorMessage(CONFLICT_ERROR)}`,
    );
  }

  // Optimistic concurrency.
  return withLog(
    setTab({ ...state, conflicts: state.conflicts + 1 }, id, { ...tab, conflict: state.server }),
    `${who} PUT If-Match v${tab.base.version}: server is at v${state.server.version}. ${apiErrorMessage(CONFLICT_ERROR)}`,
  );
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'edit': {
      const tab = state.tabs[action.tab];
      return setTab(state, action.tab, { ...tab, [action.field]: action.value });
    }
    case 'save':
      return save(state, action.tab);
    case 'keepMine': {
      const tab = state.tabs[action.tab];
      const mine = { name: tab.name, description: tab.description };
      // Their changes to other fields are kept; on a clash, mine wins. This is the user's explicit choice.
      const { merged } = mergeDocs(tab.base, mine, state.server, true);
      const next = state.strategy === 'merge' ? merged : mine;
      return commit(
        state,
        action.tab,
        next,
        `Tab ${action.tab} chose KEEP MINE: saved again with the fresh version, as v${state.server.version + 1}.`,
      );
    }
    case 'takeTheirs': {
      return withLog(
        setTab(state, action.tab, freshTab(state.server)),
        `Tab ${action.tab} chose TAKE THEIRS: its draft is replaced by ${describeDoc(state.server)}.`,
      );
    }
    case 'reload':
      return withLog(
        setTab(state, action.tab, freshTab(state.server)),
        `Tab ${action.tab} reloaded ${describeDoc(state.server)}.`,
      );
    case 'strategy':
      return withLog(
        { ...state, strategy: action.strategy },
        `Strategy is now: ${STRATEGIES.find((s) => s.value === action.strategy)?.label ?? action.strategy}.`,
      );
    case 'reset':
      return initialState(state.strategy);
  }
}

interface EditorTabProps {
  readonly id: TabId;
  readonly tab: TabState;
  readonly dispatch: (action: Action) => void;
}

function EditorTab({ id, tab, dispatch }: EditorTabProps) {
  return (
    <section aria-label={`Tab ${id}`} className="grid content-start gap-2 rounded-md border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">Tab {id}</h4>
        <Badge tone="outline">loaded v{tab.base.version}</Badge>
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`conflict-${id}-name`}>Segment name (tab {id})</Label>
        <Input
          id={`conflict-${id}-name`}
          value={tab.name}
          onChange={(e) => {
            dispatch({ type: 'edit', tab: id, field: 'name', value: e.target.value });
          }}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`conflict-${id}-description`}>Description (tab {id})</Label>
        <Input
          id={`conflict-${id}-description`}
          value={tab.description}
          onChange={(e) => {
            dispatch({ type: 'edit', tab: id, field: 'description', value: e.target.value });
          }}
        />
      </div>
      <Toolbar label={`Tab ${id} actions`}>
        <Button
          size="sm"
          disabled={tab.conflict !== null}
          onClick={() => {
            dispatch({ type: 'save', tab: id });
          }}
        >
          Save tab {id}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            dispatch({ type: 'reload', tab: id });
          }}
        >
          Reload tab {id}
        </Button>
      </Toolbar>
      {tab.conflict ? (
        <div role="alert" className="grid gap-2 rounded-md border border-danger bg-warning-soft p-2 text-xs">
          <strong>409 Conflict.</strong>
          <span>Server now has: {describeDoc(tab.conflict)}</span>
          <Toolbar label={`Tab ${id} conflict choices`}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                dispatch({ type: 'keepMine', tab: id });
              }}
            >
              Keep mine (tab {id})
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                dispatch({ type: 'takeTheirs', tab: id });
              }}
            >
              Take theirs (tab {id})
            </Button>
          </Toolbar>
        </div>
      ) : null}
    </section>
  );
}

function Demo() {
  const [state, dispatch] = useReducer(reducer, 'optimistic', initialState);

  return (
    <DemoFrame
      title="Two editors, one segment (simulated server)"
      instructions="Edit the name in Tab A and in Tab B without reloading. Save A, then save B. Change the strategy and try again."
    >
      <div className="grid max-w-sm gap-1">
        <Label htmlFor="conflict-strategy">Conflict strategy</Label>
        <Select<Strategy>
          id="conflict-strategy"
          aria-label="Conflict strategy"
          options={STRATEGIES}
          value={state.strategy}
          onValueChange={(strategy) => {
            dispatch({ type: 'strategy', strategy });
          }}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {TAB_IDS.map((id) => (
          <EditorTab key={id} id={id} tab={state.tabs[id]} dispatch={dispatch} />
        ))}
      </div>

      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Server version" value={`v${state.server.version}`} />
        <Stat
          label="Lost updates"
          value={state.lostUpdates}
          {...(state.lostUpdates > 0 ? { tone: 'bad' as const } : {})}
        />
        <Stat label="409 conflicts" value={state.conflicts} />
      </div>
      <p className="text-sm" aria-live="polite">
        Server record: <span className="font-mono text-xs">{describeDoc(state.server)}</span>
      </p>
      <Toolbar label="Demo controls">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            dispatch({ type: 'reset' });
          }}
        >
          Reset demo
        </Button>
      </Toolbar>
      <LogView label="Each save (newest last)" lines={state.log} />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        You open a segment in two browser tabs. In each tab you change something and press Save. The second save arrives
        at a server that already changed. What should happen? This is the <strong>edit conflict</strong> problem. It
        appears with two users, two tabs, a second device, or an autosave racing with a manual save.
      </p>
      <h3>Three strategies</h3>
      <ul>
        <li>
          <strong>Last write wins</strong>: the server stores whatever arrives last. It is simple and fast, but the
          first save is lost without a warning. This is the <em>lost update</em> problem.
        </li>
        <li>
          <strong>Optimistic concurrency</strong>: no locks. Each record has a <code>version</code>. The client sends
          the version it loaded. If it is still the current one, the server saves and adds one. If not, the server
          answers <strong>409 Conflict</strong> and the client lets the user pick: keep mine, or take theirs.
        </li>
        <li>
          <strong>Field-level merge</strong>: the server (or client) compares three things: what the editor loaded, what
          it changed, and what is on the server now. Changes to different fields combine. A change to the same field on
          both sides is still a conflict.
        </li>
      </ul>
      <h3>409, versions and ETags</h3>
      <p>
        HTTP has this built in. The server sends an <code>ETag</code> (a version label) with the record. For a save, the
        client sends <code>If-Match: &quot;v3&quot;</code>. If the label no longer matches, the server answers 412
        Precondition Failed, or 409 Conflict when the API uses a <code>version</code> field in the body, as Atlas does.
        In Atlas the error becomes an <code>ApiError</code> of kind <code>http</code> with status 409, so the UI can
        switch on it.
      </p>
      <h3>In Atlas</h3>
      <p>
        The segment builder and the pipeline editor both autosave a moment after you stop editing. Each save sends the
        version the draft started from. The mock server compares it with the stored version and answers 409 with the
        code <code>version_conflict</code> when it is stale. Then autosave pauses and a dialog asks: keep mine (take the
        server&apos;s version number and save on top of it) or take theirs (load the server copy). The 409 body holds
        only the error code and a message, so the client fetches the latest copy itself. Both mocks also have a
        &quot;simulate a teammate edit&quot; endpoint, so you can cause a real 409 without a second browser.
      </p>
      <h3>When this is not enough</h3>
      <p>
        If many people must edit the same text at the same time, such as in a shared document, asking people to choose
        is too slow. Collaborative editors use <strong>OT</strong> (operational transformation) or{' '}
        <strong>CRDTs</strong> (conflict-free replicated data types). They merge every change automatically and give the
        same result on every client. They are much harder to build, so use a library such as Yjs or Automerge instead of
        writing your own.
      </p>
      <Compare
        beforeNote="Last write wins: any save replaces the record, and a stale tab destroys newer work."
        before={`app.put('/segments/:id', (req, res) => {
  db.segments.set(req.params.id, req.body); // whoever is last wins
  res.json(req.body);
});`}
        afterNote="Check the version. A stale save gets 409 and the client decides."
        after={`app.put('/segments/:id', (req, res) => {
  const current = db.segments.get(req.params.id);
  if (req.body.version !== current.version) {
    return res.status(409).json({ code: 'version_conflict', current });
  }
  const next = { ...req.body, version: current.version + 1 };
  db.segments.set(req.params.id, next);
  res.json(next);
});`}
      />
      <CodeBlock
        title="Client side: turn the 409 into a choice"
        code={`try {
  await saveSegment({ ...draft, version: loaded.version });
} catch (e) {
  if (isApiError(e) && e.kind === 'http' && e.status === 409) {
    openConflictDialog({ mine: draft, theirs: await getSegment(id) });
  }
}`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'realtime/conflicts',
  track: 'realtime',
  title: 'Edit conflicts: last write wins, versions and merge',
  summary: 'Two editors save the same record. Compare lost updates, version checks with 409, and a field-level merge.',
  sayIt: 'Send the version you loaded; if the server has a newer one, answer 409 and let the user choose.',
  order: 50,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/core/api-error.ts',
      note: 'ApiError: an http error with status 409 is how a conflict reaches the UI.',
    },
    {
      path: 'packages/mock-server/src/segments/handlers.ts',
      note: 'PUT with a version returns 409 version_conflict when it is stale; simulate-edit causes one on purpose.',
    },
    {
      path: 'packages/mock-server/src/segments/store.ts',
      note: 'updateSegment: the version compare-and-set on the server side.',
    },
    {
      path: 'apps/portal/src/features/segments/hooks/useAutosave.ts',
      note: 'Debounced autosave; a 409 pauses it and asks keep mine or take theirs.',
    },
    {
      path: 'apps/portal/src/features/pipelines/hooks/useAutosave.ts',
      note: 'Pipeline autosave sends baseVersion and turns a 409 into the conflict dialog.',
    },
    {
      path: 'apps/portal/src/features/pipelines/components/ConflictDialog.tsx',
      note: "The pipeline editor's keep mine / take theirs dialog.",
    },
  ],
  questions: [
    {
      q: 'Two users edit the same record. How do you avoid a lost update?',
      a: 'I use optimistic concurrency. Each record has a version, and the client sends the version it loaded with every save. The server saves only when that version is still current, and then increases it. Otherwise it answers 409 Conflict with the current record. The client then shows the user a choice: keep mine, take theirs, or merge.',
      pocket: 'Version in the request; stale version gets 409.',
    },
    {
      q: 'Optimistic or pessimistic locking?',
      a: 'Pessimistic locking blocks others while one person edits. It is safe, but locks can stay open when a user closes the laptop, and it hurts the experience. Optimistic concurrency lets everyone edit and only checks at save time. It works well when conflicts are rare, which is true for most forms. I would use locks only when a conflict is very expensive.',
      pocket: 'Optimistic: check at save time. Pessimistic: lock while editing.',
    },
    {
      q: 'What are ETags and If-Match?',
      a: 'An ETag is a label for one version of a resource, sent by the server. On an update the client sends If-Match with that label. If the label no longer matches the current one, the server refuses with 412 Precondition Failed. It is the standard HTTP form of a version check. A version field in the body does the same job and is easier to read in an API.',
      pocket: 'ETag labels a version; If-Match makes the save conditional.',
    },
    {
      q: 'When would you use CRDTs or OT?',
      a: 'When several people edit the same content at the same time and waiting for a manual choice would be too slow, such as shared text. These methods merge every edit automatically, and all clients end in the same state. They are complex, so I would use a tested library like Yjs. For normal forms and settings, a version check is much simpler and is enough.',
      pocket: 'Live co-editing; use a library. Forms only need version checks.',
    },
  ],
});

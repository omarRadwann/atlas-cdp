/**
 * WHAT   Study cards for the Co-pilot: a sentence turned into segment rules.
 * WHY    It shows how to treat generated output as untrusted: stream, guard, diff, then accept.
 * TOPIC  Async generators; AbortSignal; zod guard; reducers as state machines; human in the loop.
 * HOW    One `StudyPage`. The Co-pilot is NOT an AI model: it is a local rule-based parser.
 * SEE    docs/walkthrough/04-segments-copilot.md (the long form of the same content)
 */
import type { StudyPage } from './types.ts';

const COP = 'apps/portal/src/features/copilot';

export const pages: readonly StudyPage[] = [
  {
    id: 'copilot',
    chapter: 4,
    title: 'Co-pilot: sentence to segment rules',
    routes: ['/copilot', '/copilot/*'],
    summary:
      'You type a sentence and the Co-pilot proposes segment rules. It is not an AI model: it is a small rule-based parser (word lists and regular expressions) in the browser, and it sends nothing to a server. The UI is built as if it were a model, so a real one could replace it later.',
    screen: [
      {
        name: 'Page title and intro',
        component: 'CopilotPage',
        file: `${COP}/pages/CopilotPage.tsx`,
        note: 'Needs copilot:use and the copilot flag. Accept creates a segment.',
      },
      {
        name: 'Sentence box, examples, quality select, Ask / Stop',
        component: 'CopilotPanel',
        file: `${COP}/components/CopilotPanel.tsx`,
        note: 'Enter or Ask starts a run. "Answer quality" can return broken JSON on purpose.',
      },
      {
        name: 'What the parser understood',
        component: 'NotesList',
        file: `${COP}/components/CopilotPanel.tsx`,
        note: 'For example gold maps to Loyalty tier. Unknown words show as not understood.',
      },
      {
        name: 'Streamed JSON box',
        component: 'CopilotPanel',
        file: `${COP}/components/CopilotPanel.tsx`,
        note: 'Grows in small pieces. It stays left-to-right (dir="ltr") on purpose, even in Arabic.',
      },
      {
        name: 'Diff view',
        component: 'DiffView',
        file: `${COP}/components/DiffView.tsx`,
        note: 'Added and removed lines with text markers, not only colour.',
      },
      {
        name: 'Accept and Reject buttons',
        component: 'CopilotPanel',
        file: `${COP}/components/CopilotPanel.tsx`,
        note: 'Shown only for a valid answer. Accept is disabled without segments:write.',
      },
    ],
    tryIt: [
      {
        id: 'example',
        action: 'Click the first example sentence and press Ask.',
        notice: 'The JSON streams in piece by piece. The Network tab shows no API request.',
      },
      {
        id: 'status',
        action: 'Watch the status line.',
        notice: '"Writing the answer…" changes to "Answer checked and valid. Review the change below."',
      },
      {
        id: 'notes',
        action: 'Read "What the parser understood".',
        notice: 'Words like gold, dubai and bought map to Loyalty tier, City and Made a purchase.',
      },
      {
        id: 'diff',
        action: 'Look at the diff.',
        notice:
          'On /copilot everything is added (nothing to compare with). In the editor sheet it compares with your current rules.',
      },
      {
        id: 'stop',
        action: 'Ask again and press Stop in the middle.',
        notice: 'The stream stops, the state becomes stopped, and no Accept button appears.',
      },
      {
        id: 'bad-quality',
        action: 'Set Answer quality to Cut-off JSON, then to Unknown operator, and press Ask each time.',
        notice: 'The guard refuses both with a reason. Nothing is applied and there is no Accept button.',
      },
      {
        id: 'nonsense',
        action: 'Ask "Customers in Doha or Kuwait City who did not log in for 60 days", then some nonsense.',
        notice: 'The first adds 3 lines. The nonsense lists words as not understood.',
      },
      {
        id: 'accept',
        action: 'Ask a good sentence and press Accept (as Marketer or Admin).',
        notice:
          'Now POST /segments goes out, then you land on /segments/seg_N and GET /segments/:id and GET /segment-fields follow.',
      },
    ],
    requests: [
      {
        method: 'POST',
        path: '/segments',
        when: 'Only when you press Accept on the /copilot page.',
        permission: 'segments:write',
        sends: 'A draft: status draft, manual schedule, name "Co-pilot: <sentence>", and the accepted rule tree.',
        returns: '201 and the new Segment (version 1).',
        cache: "Mutation, then invalidate ['segments'].",
        explain:
          'The Co-pilot itself makes no request. Generated output is only a proposal until the human accepts it.',
      },
      {
        method: 'GET',
        path: '/segments/:id',
        when: 'After Accept, when the editor opens for the new segment.',
        permission: 'segments:read',
        sends: 'The new segment id in the path.',
        returns: 'The full Segment with rule tree and version.',
        cache: "['segments','detail',id], staleTime 30 s",
        explain: 'This belongs to the segment editor you land on, not to the Co-pilot.',
      },
      {
        method: 'GET',
        path: '/segment-fields',
        when: 'After Accept, when the editor builder opens.',
        permission: 'segments:read',
        sends: 'Nothing.',
        returns: '{ fields: SegmentFieldDef[] }',
        cache: "['segments','fields'], staleTime Infinity",
        explain: 'The rule builder needs the field catalog. The lazy Co-pilot code is a JS chunk, not an API call.',
      },
    ],
    state: [
      {
        what: 'Co-pilot status (idle, streaming, ready, rejected, stopped, failed, accepted)',
        home: 'local-state',
        why: 'useReducer(copilotReducer) in useCopilot: a state machine, and stale streams are dropped by a run id.',
      },
      {
        what: 'Sentence text, answer quality, busy flag',
        home: 'local-state',
        why: 'useState in the panel; only the panel needs them.',
      },
      {
        what: 'Current run id and AbortController',
        home: 'ref',
        why: 'Not for rendering. They let a new Ask abort the old one and drop old chunks.',
      },
      {
        what: 'Co-pilot sheet open or closed (editor)',
        home: 'local-state',
        why: 'useState in CopilotSheet; it closes after Accept.',
      },
      {
        what: 'Role, copilot:use and the copilot flag',
        home: 'redux',
        why: 'Session and flags slices decide the nav link, the page and the Accept button.',
      },
      {
        what: 'Created segments after Accept',
        home: 'server',
        why: 'The mock server keeps them, and the list is invalidated after the POST.',
      },
    ],
    flows: [
      {
        title: 'Sentence to proposal',
        steps: [
          'You press Ask; CopilotPanel calls ask(sentence, quality) from useCopilot.',
          'It aborts any running request, creates an AbortController, bumps the run id and dispatches start.',
          'localEngine.ask (an async generator) calls parseCopilotSentence in the domain package.',
          'The parser normalises text and runs rules in a fixed order; each rule masks its words so later rules cannot reuse them.',
          'It yields a notes chunk, then the JSON cut into pieces of at most 6 characters, with a 12 ms pause each.',
          'The hook dispatches one action per chunk; the panel shows the growing JSON.',
          'When the stream ends, the finish action runs checkAnswer: JSON.parse then parseSegment.',
        ],
      },
      {
        title: 'The guard: untrusted output',
        steps: [
          'JSON.parse returns unknown, never a typed value.',
          'parseSegment checks the shape with zod.',
          'validateSegment checks the meaning (empty groups, empty values, limits).',
          'On failure the state is rejected with notJson or invalid and the user sees why.',
          'On success the state is ready with a trusted SegmentGroup; only then DiffView and Accept appear.',
        ],
      },
      {
        title: 'Accept',
        steps: [
          'On /copilot onAccept builds a draft with draftFromAnswer.',
          'POST /segments sends it; the segment queries are invalidated.',
          'A toast shows and the app navigates to /segments/seg_N.',
          'In the editor sheet Accept instead runs actions.edit("Co-pilot rules", () => proposed): one undo step.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Dependency inversion for the engine',
        file: `${COP}/engine/types.ts`,
        why: 'CopilotEngine.ask() returns an AsyncIterable, so a real model can replace the parser without touching the UI.',
      },
      {
        name: 'Async generator with AbortSignal',
        file: `${COP}/engine/local-engine.ts`,
        why: 'Streams chunks and stops cleanly. abortableDelay removes its listener so none leak.',
      },
      {
        name: 'Untrusted-output guard (zod + validateSegment)',
        file: `${COP}/engine/guard.ts`,
        why: 'Treats the answer as unknown input; nothing is applied unless it passes.',
      },
      {
        name: 'State machine in useReducer with a run id',
        file: `${COP}/hooks/useCopilot.ts`,
        why: 'Illegal transitions are ignored, and chunks from an older run are dropped.',
      },
      {
        name: 'Pure rule-based parser in the domain package',
        file: 'packages/domain/src/copilot/parse.ts',
        why: 'No network, easy to unit test, and shared types with the rest of the app.',
      },
      {
        name: 'LCS line diff',
        file: 'packages/domain/src/copilot/diff.ts',
        why: 'The user sees exactly what will change before accepting.',
      },
      {
        name: 'Feature boundary',
        file: `${COP}/index.ts`,
        why: 'Other features import only this file. Co-pilot has its own tiny createDraftSegment, not the segments internals.',
      },
    ],
    roles: [
      { role: 'admin', sees: 'Nav link, page and sheet. Can Accept (copilot:use and segments:write).' },
      { role: 'marketer', sees: 'Nav link, page and sheet. Can Accept.' },
      {
        role: 'analyst',
        sees: 'No copilot:use. No nav link, and /copilot shows "No access ... copilot:use". No sheet in the editor.',
      },
      { role: 'viewer', sees: 'No nav link, and /copilot shows the "No access" page.' },
    ],
    tests: [
      {
        action: 'Ask and watch the Network tab the whole time.',
        expect: 'No /api/ call until you press Accept.',
      },
      {
        action: 'Press Stop in the middle of a stream.',
        expect: 'The stream ends, the state is stopped, and no Accept button shows.',
      },
      {
        action: 'Switch Answer quality to Cut-off JSON, then Unknown operator.',
        expect:
          '"The answer is not complete JSON..." and "The answer does not have the shape of a segment...". Nothing is applied.',
      },
      {
        action: 'Ask in Arabic.',
        expect: 'Simple Arabic sentences are accepted by the parser. The JSON box stays left-to-right.',
      },
      {
        action: 'Developer panel: error rate 100, then Ask and Accept.',
        expect: 'Ask still works (no request). Accept fails with an error toast.',
      },
      {
        action: 'Sign in as Analyst and open /copilot by URL.',
        expect: '"No access ... copilot:use", and no request is sent.',
      },
      {
        action: 'Sign in as Viewer, open a segment, and look for the Co-pilot button.',
        expect: 'The editor is read-only and the Co-pilot button is not there.',
      },
      {
        action: 'In the editor, Accept in the sheet, then press Undo in the builder.',
        expect: 'The old rules return in one step. The Undo tooltip says "Undo: Co-pilot rules".',
      },
    ],
    sayIt: [
      {
        question: 'Is the Co-pilot an AI?',
        answer:
          'No. It is a rule-based parser with word lists and regular expressions, in the domain package, running in the browser with no network call. The UI is built as if it were a model: an async iterator streams tokens, there is a Stop button, and the answer is validated. A real model could plug in behind the same interface.',
      },
      {
        question: 'How do you stop a bad generated answer from doing damage?',
        answer:
          'I treat it as untrusted input. JSON.parse returns unknown, then zod checks the shape and validateSegment checks the meaning. If it fails, the user sees why and nothing is applied. If it passes, the user still sees a diff and must accept.',
      },
      {
        question: 'How does streaming work without a server?',
        answer:
          'The local engine is an async generator. It yields small chunks with a short pause, and the hook dispatches one action per chunk. Stop aborts the signal, and a run id drops chunks from an older run.',
      },
      {
        question: 'Why a reducer for the Co-pilot state?',
        answer:
          'It has clear states: idle, streaming, ready, rejected, stopped, failed, accepted. A reducer makes only legal moves possible. It can also run the guard, because the guard is a pure function.',
      },
      {
        question: 'Why is Accept one undo step in the editor?',
        answer:
          'Accept calls actions.edit with the whole proposed tree, which creates one command. One Undo restores the old rules, and autosave then treats the change like any other edit.',
      },
      {
        question: 'What is "human in the loop" here?',
        answer:
          'The output is only a proposal. It goes through the guard, then a diff, then an explicit Accept click. Nothing is saved before that.',
      },
      {
        question: 'How would you swap in a real LLM?',
        answer:
          'Implement CopilotEngine.ask() to return an AsyncIterable of chunks from the API. The hook, diff, guard and Accept flow stay the same, and the guard becomes even more important.',
      },
    ],
    files: [
      {
        path: `${COP}/hooks/useCopilot.ts`,
        why: 'The reducer, run id and abort logic.',
      },
      {
        path: `${COP}/engine/local-engine.ts`,
        why: 'The async generator that streams notes and JSON pieces.',
      },
      {
        path: `${COP}/engine/guard.ts`,
        why: 'checkAnswer: JSON.parse, then parseSegment.',
      },
      {
        path: 'packages/domain/src/copilot/parse.ts',
        why: 'The rule-based parser that turns a sentence into a segment tree.',
      },
      {
        path: `${COP}/components/CopilotPanel.tsx`,
        why: 'The UI: sentence, stream, diff, Accept and Reject.',
      },
    ],
    walkthrough: 'docs/walkthrough/04-segments-copilot.md',
  },
];

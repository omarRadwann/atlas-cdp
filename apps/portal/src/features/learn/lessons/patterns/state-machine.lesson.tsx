/**
 * WHAT   Lesson: the State machine pattern, shown with Atlas's real connection machine.
 * WHY    "Why not just use booleans?" is a very common interview question. A socket has five
 *        real moments, and booleans allow mixes that can never happen.
 * TOPIC  State machine pattern; transition tables; impossible states; string unions.
 * HOW    The demo imports the real `transition` function and `CONNECTION_STATUSES` from Atlas.
 *        Each button sends one event. If the event is not allowed in the current status, the
 *        status does not change and the log says it was ignored. The table at the bottom is
 *        built by calling `transition` for every status and event, so it is always the truth.
 * TRADE-OFF  A machine is more setup than two booleans. It pays off as soon as three or more
 *        flags depend on each other.
 * SAY IT "A state machine lists the allowed moves, so impossible states cannot exist."
 * SEE    apps/portal/src/shared/realtime/connection-machine.ts, apps/portal/src/features/segments/wizard-machine.ts,
 *        apps/portal/src/features/copilot/hooks/useCopilot.ts, learn/realtime/reconnect
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, cn } from '@atlas/ui';
import { useState } from 'react';
import {
  CONNECTION_STATUSES,
  transition,
  type ConnectionEvent,
  type ConnectionStatus,
} from '@/shared/realtime/connection-machine.ts';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Stat, Toolbar } from '../../components/index.ts';

// The real machine does not export its event list, only the type. We list the names here.
// WHY `satisfies`: if Atlas removes or renames an event, this line stops compiling.
const EVENTS = ['CONNECT', 'OPENED', 'LOST', 'RETRY', 'DISCONNECT'] as const satisfies readonly ConnectionEvent[];

// Three flags a beginner might use instead of one status. Only the number of mixes matters here.
const FLAG_COUNT = 3;

function StatusStrip({ status }: { status: ConnectionStatus }) {
  return (
    <ol aria-label="All statuses" className="flex flex-wrap gap-2">
      {CONNECTION_STATUSES.map((s) => (
        <li key={s}>
          <Badge tone={s === status ? 'primary' : 'outline'} aria-current={s === status ? 'true' : undefined}>
            {s}
          </Badge>
        </li>
      ))}
    </ol>
  );
}

function TransitionTable({ current }: { current: ConnectionStatus }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <caption className="pb-1 text-start text-muted-foreground">
          Transition map, built live by calling the real <code>transition</code>. A dash means "ignored".
        </caption>
        <thead>
          <tr>
            <th scope="col" className="border p-1 text-start">
              From \ event
            </th>
            {EVENTS.map((e) => (
              <th key={e} scope="col" className="border p-1 text-start font-mono">
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CONNECTION_STATUSES.map((s) => (
            <tr key={s} className={cn(s === current && 'bg-primary-soft')}>
              <th scope="row" className="border p-1 text-start font-mono">
                {s}
              </th>
              {EVENTS.map((e) => {
                const next = transition(s, e);
                return (
                  <td key={e} className="border p-1 font-mono">
                    {next === s ? <span className="text-muted-foreground">-</span> : next}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Demo() {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [log, setLog] = useState<readonly string[]>([]);

  const send = (event: ConnectionEvent) => {
    const next = transition(status, event);
    // WHY compare: the real `transition` returns the same status for a blocked event.
    // No self-loops exist in this map, so "same status" means "not allowed".
    const allowed = next !== status;
    setLog((lines) => [
      ...lines,
      allowed ? `${event}: ${status} -> ${next}` : `${event}: ignored in "${status}" (not allowed)`,
    ]);
    if (allowed) setStatus(next);
  };

  return (
    <DemoFrame
      title="Connection state machine"
      instructions="Press events in any order. Buttons that look faded are not allowed now; press one anyway and see it ignored."
    >
      <StatusStrip status={status} />
      <p aria-live="polite" className="text-sm">
        Current status: <strong className="font-mono">{status}</strong>
      </p>

      <Toolbar label="Events">
        {EVENTS.map((event) => {
          const allowed = transition(status, event) !== status;
          return (
            // PITFALL: we use `aria-disabled`, not `disabled`. A truly disabled button cannot be
            // pressed, so the reader could not see what "ignored" means. The machine is still the
            // real guard: pressing a faded button changes nothing.
            <Button
              key={event}
              size="sm"
              variant={allowed ? 'primary' : 'outline'}
              aria-disabled={!allowed}
              className={cn(!allowed && 'opacity-50')}
              onClick={() => send(event)}
            >
              {event}
            </Button>
          );
        })}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setStatus('idle');
            setLog([]);
          }}
        >
          Reset
        </Button>
      </Toolbar>

      <LogView label="Transition log" lines={log} empty="Press CONNECT to start." />

      <TransitionTable current={status} />

      <Toolbar label="Counts">
        <Stat label="Machine statuses" value={CONNECTION_STATUSES.length} />
        <Stat label={`Mixes of ${FLAG_COUNT} booleans`} value={2 ** FLAG_COUNT} tone="bad" />
      </Toolbar>
      <p className="text-xs text-muted-foreground">
        Both numbers are computed live. Three flags make {2 ** FLAG_COUNT} mixes, but the socket only has{' '}
        {CONNECTION_STATUSES.length} real moments. The extra mixes are the impossible states.
      </p>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A <strong>state machine</strong> says: "The thing is in exactly one status. Only these events can move it, and
        only to these next statuses." Everything else is ignored. You write the allowed moves once, as a table.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>connection-machine.ts</code> models the real-time connection: <code>idle</code>, <code>connecting</code>
          , <code>open</code>, <code>reconnecting</code> and <code>closed</code>.
        </li>
        <li>
          <code>transition(status, event)</code> is a pure function. It is easy to unit test and has no React inside.
        </li>
        <li>
          The table type is <code>Record&lt;Status, Partial&lt;Record&lt;Event, Status&gt;&gt;&gt;</code>, so the
          compiler checks every name you write.
        </li>
        <li>
          <code>segments/wizard-machine.ts</code> runs the &quot;create segment&quot; wizard as a reducer machine:
          steps, the furthest step reached, and a submit phase. A double click on &quot;Next&quot; cannot skip a
          step, because the reducer ignores events the current state does not allow.
        </li>
        <li>
          <code>useCopilot</code> is a reducer machine whose states carry data: <code>ready</code> has a checked
          tree, <code>rejected</code> has the reason. Because the state is a discriminated union, &quot;ready but no
          tree&quot; cannot even be written.
        </li>
      </ul>
      <p>
        The GoF <strong>State pattern</strong> is the object-oriented version: each state is an object that handles
        events and picks the next state. A transition table or a reducer is the same idea as data and a pure
        function.
      </p>
      <Compare
        beforeNote="Boolean flags. Each flag is simple, but together they allow mixes that make no sense."
        before={`const [isConnected, setIsConnected] = useState(false);
const [isRetrying, setIsRetrying] = useState(false);
const [isClosed, setIsClosed] = useState(false);
// isConnected && isRetrying ?  isClosed && isConnected ?
// Every update must remember to fix the other flags.`}
        afterNote="One status plus a table of allowed moves. Impossible mixes cannot be written."
        after={`const TRANSITIONS = {
  idle:         { CONNECT: 'connecting' },
  connecting:   { OPENED: 'open', LOST: 'reconnecting', DISCONNECT: 'closed' },
  open:         { LOST: 'reconnecting', DISCONNECT: 'closed' },
  reconnecting: { RETRY: 'connecting', DISCONNECT: 'closed' },
  closed:       { CONNECT: 'connecting' },
};
const next = TRANSITIONS[status][event] ?? status;`}
      />
      <CodeBlock
        title="Using it in a reducer-like way"
        code={`const [status, setStatus] = useState<ConnectionStatus>('idle');
function send(event: ConnectionEvent) {
  setStatus(transition(status, event)); // blocked events keep the same status
}`}
      />
      <p>
        <strong>Pitfall:</strong> a machine is not only for UI. Because it is a plain function, the same table also
        guards the real client, the fake client in tests, and any log or chart that wants the status.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/state-machine',
  track: 'patterns',
  title: 'State machine pattern',
  summary: 'Replace tangled boolean flags with one status and a table of allowed transitions.',
  sayIt: 'A state machine lists the allowed moves, so impossible states cannot exist.',
  order: 80,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/realtime/connection-machine.ts',
      note: 'The real transition table, transition() and backoffDelay().',
    },
    {
      path: 'apps/portal/src/shared/realtime/realtime-client.ts',
      note: 'The client that uses the machine for its status.',
    },
    {
      path: 'apps/portal/src/features/segments/wizard-machine.ts',
      note: 'The segment wizard as a reducer machine: steps, allowed moves and the submit phase.',
    },
    {
      path: 'apps/portal/src/features/copilot/hooks/useCopilot.ts',
      note: 'copilotReducer: a machine whose states carry data (idle, streaming, ready, rejected...).',
    },
  ],
  questions: [
    {
      q: 'Why use a state machine instead of boolean flags?',
      a: 'Flags are independent, but real states depend on each other. Three flags give eight mixes, and most of them are impossible, like connected and closed at the same time. A machine has one status, so every value is valid by design. I also write the allowed moves in one table, which is easy to read and to test.',
      pocket: 'One status plus a transition table makes impossible states unrepresentable.',
    },
    {
      q: 'What should happen when an event is not allowed in the current status?',
      a: 'The simplest rule is to ignore it and keep the same status, which is what Atlas does. This makes the machine safe against late or duplicate events, for example a RETRY timer that fires after the user closed the connection. For debugging I can also log the ignored event. Some systems throw instead, but that is risky for events that come from the network.',
      pocket: 'Ignore it and stay put; optionally log it.',
    },
    {
      q: 'When is a state machine too much?',
      a: 'If there is only one flag, like an open or closed menu, a boolean is clearer. A machine starts to pay off when several flags depend on each other, or when the order of steps matters, like a wizard or a connection. I also look at how many bugs came from "this should not be possible". If the answer is none, I keep it simple.',
      pocket: 'One independent flag: boolean. Linked flags or ordered steps: machine.',
    },
    {
      q: 'How do you test a state machine?',
      a: 'Because the transition function is pure, I test it without React. I check each allowed move, and I check that blocked events return the same status. A table test with status, event and expected result is short and covers everything. The UI tests then only check that buttons send the right events.',
      pocket: 'Pure function plus a table test of every status and event.',
    },
  ],
});

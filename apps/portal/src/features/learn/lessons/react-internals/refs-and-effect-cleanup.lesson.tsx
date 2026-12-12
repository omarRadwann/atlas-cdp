/**
 * WHAT   Lesson: effects as synchronisation with an outside system, why every setup needs a
 *        matching cleanup, how cleanups fix race conditions, and refs (values and DOM nodes)
 *        including React 19 ref callbacks that return a cleanup.
 * WHY    Missing cleanups cause leaked connections, double subscriptions and "wrong data
 *        shown" race bugs: the most common effect bugs in real code.
 * TOPIC  React internals: effect lifecycle (setup, cleanup before the next setup and on unmount),
 *        dependency arrays, stale responses, useRef, ref callbacks with cleanup.
 * HOW    Part 1: a fake chat connection per room; turn the cleanup off and watch open
 *        connections pile up. Part 2: a slow and a fast request; turn the "ignore" flag off and
 *        the slow, old answer overwrites the new one. Part 3: a ref callback logs attach/detach.
 * TRADE-OFF  The ignore flag drops stale results but the request still runs; AbortController
 *        also stops the network work (Atlas passes TanStack Query's `signal` for that).
 * SAY IT "An effect synchronises with something outside React; its cleanup undoes the setup, and React runs it before the next setup and on unmount, which also fixes fetch races."
 * SEE    apps/portal/src/shared/api/http-client.ts (AbortSignal), learn/react-internals/strict-mode
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, Input, Label } from '@atlas/ui';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import { LogView, Stat, createLog } from './kit.tsx';

const log = createLog(12);
const ROOMS = ['general', 'vip-customers', 'support'] as const;
let openConnections = 0;

/** A fake connection to a chat server (an outside system). */
function connect(room: string) {
  openConnections += 1;
  log.push(`connect("${room}")  open = ${openConnections}`);
  log.flush();
  return {
    disconnect() {
      openConnections -= 1;
      log.push(`disconnect("${room}")  open = ${openConnections}`);
      log.flush();
    },
  };
}

function ChatRoom({ room, cleanup, onChange }: { room: string; cleanup: boolean; onChange: () => void }) {
  useEffect(() => {
    const connection = connect(room);
    onChange();
    if (!cleanup) return; // PITFALL: no cleanup -> the old connection stays open forever
    return () => {
      connection.disconnect();
      onChange();
    };
  }, [room, cleanup, onChange]);
  return <p className="text-sm">Connected to #{room}</p>;
}

const PEOPLE: Record<string, { name: string; delay: number }> = {
  slow: { name: 'Amal (slow server: 1500 ms)', delay: 1500 },
  fast: { name: 'Faris (fast server: 200 ms)', delay: 200 },
};

function Profile({ id, ignoreStale }: { id: string; ignoreStale: boolean }) {
  const [shown, setShown] = useState('Loading…');
  useEffect(() => {
    let ignore = false;
    const person = PEOPLE[id];
    window.setTimeout(() => {
      if (ignoreStale && ignore) {
        log.push(`dropped stale answer for "${id}"`);
        log.flush();
        return;
      }
      setShown(person?.name ?? 'Unknown');
    }, person?.delay ?? 0);
    // We keep the timer running (not clearTimeout) so the log can show the dropped answer.
    return () => {
      ignore = true; // the answer for this id is no longer wanted
    };
  }, [id, ignoreStale]);
  return (
    <p className="text-sm" aria-live="polite">
      Selected: <strong>{PEOPLE[id]?.name}</strong> · Shown: <strong>{shown}</strong>
    </p>
  );
}

function Demo() {
  const [room, setRoom] = useState<string>('general');
  const [cleanup, setCleanup] = useState(true);
  const [open, setOpen] = useState(0);
  const [personId, setPersonId] = useState('fast');
  const [ignoreStale, setIgnoreStale] = useState(true);
  const [showInput, setShowInput] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  // Stable callback so the effect dependency does not change every render.
  const refresh = useCallback(() => setOpen(openConnections), []);
  // WHY useCallback: an inline ref callback is a new function every render, so React would
  // detach and re-attach the ref (and run its cleanup) on every render.
  const attachInput = useCallback((node: HTMLInputElement | null) => {
    inputRef.current = node;
    log.push('ref callback: input attached');
    // React 19: a ref callback may return a cleanup, called on detach.
    return () => {
      inputRef.current = null;
      log.push('ref cleanup: input detached');
    };
  }, []);

  return (
    <div className="grid gap-6">
      <section className="grid gap-3" aria-label="Part 1: connections">
        <h3 className="text-sm font-semibold">1. Setup and cleanup</h3>
        <LabeledSwitch label="Effect returns a cleanup" checked={cleanup} onCheckedChange={setCleanup} />
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Room">
          {ROOMS.map((name) => (
            <Button
              key={name}
              size="sm"
              variant={room === name ? 'primary' : 'outline'}
              aria-pressed={room === name}
              onClick={() => setRoom(name)}
            >
              #{name}
            </Button>
          ))}
          <Stat label="Open connections" value={open} />
        </div>
        <ChatRoom room={room} cleanup={cleanup} onChange={refresh} />
      </section>

      <section className="grid gap-3" aria-label="Part 2: race condition">
        <h3 className="text-sm font-semibold">2. Race conditions</h3>
        <LabeledSwitch
          label="Ignore stale answers in the cleanup"
          checked={ignoreStale}
          onCheckedChange={setIgnoreStale}
          hint="Click Amal, then Faris quickly. Off: Amal's slow answer arrives last and wins."
        />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setPersonId('slow')}>
            Load Amal (slow)
          </Button>
          <Button size="sm" variant="outline" onClick={() => setPersonId('fast')}>
            Load Faris (fast)
          </Button>
        </div>
        <Profile id={personId} ignoreStale={ignoreStale} />
      </section>

      <section className="grid gap-3" aria-label="Part 3: refs">
        <h3 className="text-sm font-semibold">3. Refs</h3>
        <div className="flex flex-wrap items-end gap-2">
          {showInput ? (
            <div className="grid gap-1">
              <Label htmlFor={inputId}>Note</Label>
              <Input id={inputId} className="h-8 w-48" ref={attachInput} />
            </div>
          ) : (
            <Badge tone="outline">input removed</Badge>
          )}
          <Button size="sm" variant="outline" onClick={() => inputRef.current?.focus()} disabled={!showInput}>
            Focus via ref
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setShowInput((v) => !v);
              window.setTimeout(log.flush, 0);
            }}
          >
            {showInput ? 'Remove input' : 'Add input'}
          </Button>
        </div>
      </section>
      <LogView log={log} title="Effect and ref log" />
      <Callout tone="info">
        In development, Strict Mode mounts every effect twice (setup, cleanup, setup). You will see an extra connect and
        disconnect on first load. With a correct cleanup it changes nothing.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        An effect keeps your component <strong>in sync</strong> with something outside React: a connection, a
        subscription, a timer, a DOM API. Think in pairs: setup starts the sync, cleanup stops it.
      </p>
      <CodeBlock
        title="The lifecycle of one effect"
        code={`useEffect(() => {
  const connection = connect(room);   // setup (after commit)
  return () => connection.disconnect(); // cleanup
}, [room]);
// mount: setup(general)
// room changes: cleanup(general) -> setup(support)
// unmount: cleanup(support)`}
      />
      <h3>Cleanups fix race conditions</h3>
      <CodeBlock
        code={`useEffect(() => {
  const controller = new AbortController();
  fetchProfile(id, { signal: controller.signal }).then(setProfile).catch(ignoreAbort);
  return () => controller.abort(); // the old request cannot overwrite the new one
}, [id]);`}
      />
      <h3>Refs</h3>
      <ul>
        <li>
          <code>useRef</code> holds a mutable value that survives renders and does <em>not</em> cause a render when
          changed: timer ids, the previous value, a DOM node.
        </li>
        <li>
          Do not read or write <code>ref.current</code> during render (except lazy init); do it in handlers and effects.
        </li>
        <li>
          React 19: <code>ref</code> is a normal prop on function components (no <code>forwardRef</code>), and a ref
          callback can return a cleanup function.
        </li>
      </ul>
      <Callout tone="pitfall">
        If an effect only computes something from props or state, it is not an effect: compute it during render. If it
        responds to a click, put it in the click handler.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/refs-and-effect-cleanup',
  track: 'react-internals',
  order: 11,
  title: 'Effects, cleanup and refs',
  summary:
    'Effects synchronise with outside systems; cleanups undo the setup and stop races; refs hold values that do not cause renders.',
  sayIt:
    'An effect synchronises with an outside system, so every setup has a cleanup that React runs before the next setup and on unmount; the same cleanup aborts stale requests, and refs keep mutable values without re-rendering.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/shared/api/http-client.ts',
      note: 'Requests accept an AbortSignal, so stale queries are cancelled.',
    },
    {
      path: 'apps/portal/src/features/learn/lib/progress.ts',
      note: 'subscribe returns an unsubscribe that removes the storage listener.',
    },
    {
      path: 'apps/portal/src/features/learn/pages/LessonPage.tsx',
      note: 'A ref to the heading moves focus after navigation.',
    },
  ],
  questions: [
    {
      q: 'When does React run an effect cleanup?',
      a: 'React runs the cleanup before it runs the effect again with new dependencies, and once when the component unmounts. So for a room change the order is cleanup for the old room, then setup for the new room. In development Strict Mode also runs setup, cleanup, setup once on mount to prove the cleanup works. The cleanup must undo exactly what the setup did.',
      pocket: 'Before the next setup and on unmount.',
    },
    {
      q: 'How do you avoid race conditions when fetching in an effect?',
      a: 'Two responses can arrive in a different order than the requests were sent, so an old answer can overwrite a new one. In the effect cleanup, set an ignore flag or call abort on an AbortController for that request. Then the result of an outdated request is dropped or the request is cancelled. In real apps a data library such as TanStack Query handles this with query keys and the signal it passes to the fetch function.',
      pocket: 'Abort or ignore the old request in the cleanup.',
    },
    {
      q: 'What is the difference between useRef and useState?',
      a: 'Both keep a value between renders. Changing state schedules a render and the new value is a snapshot in the next render. Changing ref.current does not render anything; the value is mutable and read immediately. Use state for anything shown on screen and refs for things like timer ids, DOM nodes, or the latest callback. Reading refs during render makes output depend on data React does not track.',
      pocket: 'State re-renders and is a snapshot; a ref is a mutable box that does not.',
    },
  ],
});

/**
 * WHAT   Lesson: optimistic updates with TanStack Query, shown with a list of consent switches.
 * WHY    Waiting for the server before a switch moves feels slow. An optimistic update changes the
 *        screen at once, then fixes it if the server says no. Customer 360 consent uses this idea.
 * TOPIC  `useMutation`: `onMutate` (cancel, snapshot, write cache), `onError` (rollback),
 *        `onSettled` (invalidate); React 19 `useOptimistic` as the alternative.
 * HOW    The demo has its own QueryClient and a simulated server with a delay and a
 *        "make the next save fail" switch. Every callback writes a line to a log, so you see the
 *        order of the steps, the rollback, and the refetch that confirms the truth.
 * TRADE-OFF  Optimistic code is more code and more ways to be wrong (races, rollback). Use it only
 *        where an instant response matters and failure is rare.
 * SAY IT "Cancel, snapshot, write the cache, roll back on error, and always refetch on settle."
 * SEE    apps/portal/src/features/customers/hooks/useConsentMutation.ts, apps/portal/src/app/query-client.ts,
 *        learn/state/server-vs-client-state
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label, Switch } from '@atlas/ui';
import {
  QueryClient,
  QueryClientProvider,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Toolbar } from '../../components/index.ts';

const CONSENTS = [
  { key: 'email', label: 'Email marketing' },
  { key: 'sms', label: 'SMS offers' },
  { key: 'push', label: 'Push notifications' },
  { key: 'profiling', label: 'Profiling for recommendations' },
] as const;
type ConsentKey = (typeof CONSENTS)[number]['key'];
type Consents = Readonly<Record<ConsentKey, boolean>>;

const INITIAL: Consents = { email: true, sms: false, push: false, profiling: true };
const CONSENT_QUERY_KEY = ['customers', 'consent', 'demo'] as const;
const SERVER_DELAY_MS = 900;

/** Simulated server: in-memory, with a delay and an optional single failure. */
function createConsentServer(onLog: (line: string) => void) {
  let saved: Consents = INITIAL;
  let failNext = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = <T,>(work: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        try {
          resolve(work());
        } catch (error) {
          reject(error instanceof Error ? error : new Error('Server error'));
        }
      }, SERVER_DELAY_MS);
      timers.add(timer);
    });
  return {
    setFailNext: (value: boolean) => {
      failNext = value;
    },
    getConsents: () => {
      onLog('server: GET consents');
      // Copy the value now, so a later change cannot alter this answer.
      const snapshot = saved;
      return later(() => snapshot);
    },
    save: (key: ConsentKey, value: boolean) => {
      onLog(`server: PUT ${key}=${String(value)}`);
      const shouldFail = failNext;
      failNext = false;
      return later(() => {
        if (shouldFail) throw new Error('Simulated server error (HTTP 500)');
        saved = { ...saved, [key]: value };
        return saved;
      });
    },
    reset: () => {
      saved = INITIAL;
      failNext = false;
    },
    cancelAll: () => {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}
type ConsentServer = ReturnType<typeof createConsentServer>;

interface MutationInput {
  readonly key: ConsentKey;
  readonly value: boolean;
}

function ConsentList({
  server,
  optimistic,
  onLog,
}: {
  server: ConsentServer;
  optimistic: boolean;
  onLog: (line: string) => void;
}) {
  const queryClient = useQueryClient();
  const consents = useQuery({ queryKey: CONSENT_QUERY_KEY, queryFn: () => server.getConsents(), staleTime: Infinity });
  const saving = useIsMutating({ mutationKey: ['consent-save'] });

  const mutation = useMutation({
    mutationKey: ['consent-save'],
    mutationFn: (input: MutationInput) => server.save(input.key, input.value),
    onMutate: async (input) => {
      onLog(`1 onMutate: ${input.key} -> ${String(input.value)}`);
      if (!optimistic) return { previous: undefined };
      // Step 1: stop a running refetch, or its old answer could overwrite our guess.
      await queryClient.cancelQueries({ queryKey: CONSENT_QUERY_KEY });
      // Step 2: keep a snapshot so we can go back.
      const previous = queryClient.getQueryData<Consents>(CONSENT_QUERY_KEY);
      // Step 3: write the guess into the cache. The switch moves now.
      queryClient.setQueryData<Consents>(CONSENT_QUERY_KEY, (old) =>
        old ? { ...old, [input.key]: input.value } : old,
      );
      onLog('   cache updated before the server answered');
      return { previous };
    },
    onError: (error, input, context) => {
      onLog(`2 onError: ${error.message}`);
      // PITFALL: roll back with the snapshot from onMutate, not by reading the cache again.
      if (context?.previous) {
        queryClient.setQueryData<Consents>(CONSENT_QUERY_KEY, context.previous);
        onLog(`   rolled back ${input.key}`);
      }
    },
    onSuccess: () => {
      onLog('2 onSuccess: server accepted the change');
    },
    onSettled: async () => {
      onLog('3 onSettled: invalidate, so the server value is the final truth');
      await queryClient.invalidateQueries({ queryKey: CONSENT_QUERY_KEY });
      onLog('   refetch finished');
    },
  });

  if (!consents.data) return <p className="text-sm text-muted-foreground">Loading consents (simulated)...</p>;
  const data = consents.data;
  return (
    <div className="grid gap-2" aria-live="polite">
      <ul className="grid gap-2" aria-label="Consents">
        {CONSENTS.map(({ key, label }) => (
          <li
            key={key}
            className="flex items-center justify-between gap-2 rounded-md border bg-background px-3 py-2 text-sm"
          >
            <Label htmlFor={`consent-${key}`}>{label}</Label>
            <Switch
              id={`consent-${key}`}
              checked={data[key]}
              onCheckedChange={(checked) => mutation.mutate({ key, value: checked })}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Badge tone={saving > 0 ? 'warning' : 'success'}>{saving > 0 ? `saving ${saving}...` : 'idle'}</Badge>
        <Badge tone={consents.isFetching ? 'warning' : 'outline'}>
          {consents.isFetching ? 'refetching' : 'cache is current'}
        </Badge>
        {mutation.isError ? <Badge tone="danger">last save failed and was rolled back</Badge> : null}
      </div>
    </div>
  );
}

function Demo() {
  const [log, setLog] = useState<string[]>([]);
  const [onLog] = useState(() => (line: string) => setLog((lines) => [...lines, line].slice(-40)));
  const [server] = useState(() => createConsentServer(onLog));
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }),
  );
  const [optimistic, setOptimistic] = useState(true);
  const [failNext, setFailNext] = useState(false);

  // WHY cleanup: pending simulated answers must not run after the demo is gone.
  useEffect(() => () => server.cancelAll(), [server]);

  return (
    <DemoFrame
      title="Consent switches with a slow, sometimes failing server"
      instructions="Flip a switch with optimistic updates on: it moves at once. Now turn on 'Make the next save fail' and flip again: it moves, then jumps back. Turn optimistic off to feel the wait."
    >
      <Toolbar label="Demo controls">
        <span className="inline-flex items-center gap-2">
          <Switch id="opt-mode" checked={optimistic} onCheckedChange={setOptimistic} />
          <Label htmlFor="opt-mode">Optimistic update</Label>
        </span>
        <span className="inline-flex items-center gap-2">
          <Switch
            id="opt-fail"
            checked={failNext}
            onCheckedChange={(checked) => {
              setFailNext(checked);
              server.setFailNext(checked);
            }}
          />
          <Label htmlFor="opt-fail">Make the next save fail</Label>
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            server.cancelAll();
            server.reset();
            queryClient.clear();
            setFailNext(false);
            setLog([]);
            void queryClient.invalidateQueries({ queryKey: CONSENT_QUERY_KEY });
          }}
        >
          Reset demo
        </Button>
      </Toolbar>
      <p className="text-xs text-muted-foreground">
        The server is simulated in memory and answers after {SERVER_DELAY_MS} ms.
      </p>
      <QueryClientProvider client={queryClient}>
        <ConsentList server={server} optimistic={optimistic} onLog={onLog} />
      </QueryClientProvider>
      <LogView label="What happened, in order" lines={log} empty="Flip a switch." />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        An <strong>optimistic update</strong> shows the result of a change before the server confirms it. You guess that
        the save will work. If it fails, you go back. The switch feels instant, which matters for small, frequent
        actions such as a consent toggle in the Customer 360 view.
      </p>
      <h3>The four steps in TanStack Query</h3>
      <ol>
        <li>
          <code>onMutate</code>: cancel running queries for the key, take a snapshot of the cache, write the guess into
          the cache, and return the snapshot as context.
        </li>
        <li>
          <code>onError</code>: put the snapshot back (rollback).
        </li>
        <li>
          <code>onSettled</code>: runs after success or error. Invalidate the key, so the server value wins.
        </li>
        <li>The query is the single source of truth, so no second copy of the data exists.</li>
      </ol>
      <p>
        In Atlas, <code>useConsentMutation</code> follows these steps for the Customer 360 consent switches, and shows a
        toast when it rolls back. In TanStack Query 5 the value returned by <code>onMutate</code> is passed on as{' '}
        <code>onMutateResult</code> (the third argument of <code>onError</code>, the fourth of <code>onSettled</code>),
        and the last argument of every callback gives the <code>client</code>.
      </p>
      <CodeBlock
        title="The shape of the code"
        code={`useMutation({
  mutationFn: saveConsent,
  onMutate: async (next) => {
    await queryClient.cancelQueries({ queryKey });          // 1. stop races
    const previous = queryClient.getQueryData(queryKey);    // 2. snapshot
    queryClient.setQueryData(queryKey, (old) => merge(old, next)); // 3. guess
    return { previous };
  },
  onError: (_err, _next, ctx) => queryClient.setQueryData(queryKey, ctx?.previous),
  onSettled: () => queryClient.invalidateQueries({ queryKey }),
});`}
      />
      <Compare
        beforeNote="Wait for the server. Safe and simple, but the switch is slow on a bad network."
        before={`const m = useMutation({
  mutationFn: saveConsent,
  onSuccess: () => queryClient.invalidateQueries({ queryKey }),
});
// the switch moves only after save + refetch`}
        afterNote="Write the guess first and roll back on error. Instant feel, more code to get right."
        after={`const m = useMutation({
  mutationFn: saveConsent,
  onMutate: guessIntoCache,   // snapshot + setQueryData
  onError: rollbackFromSnapshot,
  onSettled: refetchTruth,
});`}
      />
      <h3>
        React 19 <code>useOptimistic</code>
      </h3>
      <p>
        React 19 has <code>useOptimistic(state, reducer)</code>. It shows a temporary value while an async action runs
        and drops it when the action ends. It is good for a single component with a form action. We use the Query cache
        here because many components read the same consents, and the cache gives rollback and refetch for all of them.
      </p>
      <p>
        <strong>PITFALL:</strong> skipping <code>cancelQueries</code> lets a slow refetch overwrite your guess. Skipping{' '}
        <code>onSettled</code> leaves the screen wrong if the server changed something else.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'state/optimistic-updates',
  track: 'state',
  title: 'Optimistic updates',
  summary:
    'Update the screen before the server answers, roll back on error, and refetch to confirm. Includes React 19 useOptimistic.',
  sayIt:
    'Cancel, snapshot, write the cache, roll back on error, and always refetch on settle so the server stays the truth.',
  order: 70,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'apps/portal/src/app/query-client.ts', note: 'The real QueryClient defaults; mutations do not retry.' },
    { path: 'apps/portal/src/shared/api/query-keys.ts', note: 'Key convention that invalidateQueries relies on.' },
    {
      path: 'apps/portal/src/features/customers/hooks/useConsentMutation.ts',
      note: 'Customer 360 consent switches: the optimistic mutation with rollback and a toast.',
    },
    {
      path: 'apps/portal/src/features/customers/hooks/useTagMutations.ts',
      note: 'The other style: wait for the server, then write its answer into the cache.',
    },
  ],
  questions: [
    {
      q: 'How do you implement an optimistic update with TanStack Query?',
      a: 'In onMutate I cancel running queries for the key, save a snapshot of the cache, and write the new value into the cache with setQueryData. I return the snapshot as context. In onError I restore the snapshot. In onSettled I invalidate the query so the server value becomes the final truth.',
      pocket: 'onMutate: cancel, snapshot, set cache; onError: roll back; onSettled: invalidate.',
    },
    {
      q: 'Why do you call cancelQueries in onMutate?',
      a: 'A refetch may already be running. When it ends, it would write the old server value over my optimistic value, and the switch would flicker back. Cancelling the running query avoids this race. The refetch in onSettled brings the real value later.',
      pocket: 'It stops an old in-flight response from overwriting the guess.',
    },
    {
      q: 'When should you not use an optimistic update?',
      a: 'When failure is common, when the result depends on server rules the client cannot predict, or when a wrong guess is costly, such as a payment. Then I show a pending state and wait. When I do use it, I tell the user about a rollback: in Atlas a failed consent save shows a toast. Simple actions that rarely fail are the best fit.',
      pocket: 'Skip it when failure is likely or a wrong guess is costly.',
    },
    {
      q: 'What is useOptimistic and how is it different?',
      a: 'useOptimistic is a React 19 hook that gives a temporary value while an async action runs. When the action ends, React drops it and shows the real state. It has no cache, so it fits one component or form. With TanStack Query the guess lives in the shared cache, which suits many readers and gives rollback and refetch tools.',
      pocket: 'useOptimistic is local and temporary; the Query cache is shared.',
    },
  ],
});

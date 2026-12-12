/**
 * WHAT   Lesson: the Command pattern, shown with Atlas's real undo/redo engine.
 * WHY    Undo/redo is a classic senior interview topic, and Atlas uses one engine for the
 *        pipeline canvas and the segment builder.
 * TOPIC  Command pattern; undo/redo; coalescing; immutable updates.
 * HOW    The demo keeps a small list of "nodes". Each change is a command object with
 *        `apply` and `revert`, run through `createHistory` from `@atlas/domain`.
 *        A slider sends many "move" commands with one `coalesceKey`, so a whole drag undoes
 *        as one step.
 * TRADE-OFF  Commands are more code than saving snapshots, but each step stores only the change.
 * SAY IT "Each change is an object that can apply and revert itself, so undo is walking a stack."
 * SEE    packages/domain/src/history/history.ts, learn/solid/open-closed
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { createHistory, type Command } from '@atlas/domain';
import { Badge, Button, Label } from '@atlas/ui';
import { useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, LogView, Prose, Toolbar } from '../../components/index.ts';

interface DemoNode {
  readonly id: number;
  readonly label: string;
  readonly x: number;
}
type Doc = readonly DemoNode[];

// Command factories: each returns an object that knows how to do and undo one change.
const addNode = (node: DemoNode): Command<Doc> => ({
  label: `Add ${node.label}`,
  apply: (doc) => [...doc, node],
  revert: (doc) => doc.filter((n) => n.id !== node.id),
});

const moveNode = (id: number, from: number, to: number): Command<Doc> => ({
  label: `Move node ${id}`,
  // WHY coalesceKey: a slider sends dozens of moves; the user expects one undo step.
  coalesceKey: `move-${id}`,
  apply: (doc) => doc.map((n) => (n.id === id ? { ...n, x: to } : n)),
  revert: (doc) => doc.map((n) => (n.id === id ? { ...n, x: from } : n)),
});

const removeNode = (node: DemoNode, index: number): Command<Doc> => ({
  label: `Remove ${node.label}`,
  apply: (doc) => doc.filter((n) => n.id !== node.id),
  // Revert puts the node back at its old position in the list.
  revert: (doc) => [...doc.slice(0, index), node, ...doc.slice(index)],
});

const NAMES = ['Web events', 'Filter', 'Dedupe', 'Email tool', 'Warehouse'];

function Demo() {
  // WHY useState(() => ...): one history per mounted demo, created once, safe to read in render.
  const [history] = useState(() => createHistory<Doc>({ maxDepth: 20 }));
  const [doc, setDoc] = useState<Doc>([{ id: 1, label: 'Web events', x: 10 }]);
  const [nextId, setNextId] = useState(2);
  const [selected, setSelected] = useState(1);

  // PITFALL: do not call history inside a setState updater. Strict Mode runs updaters twice
  // in development, so the command would be pushed twice. Read `doc` from this render instead.
  const run = (command: Command<Doc>) => setDoc(history.execute(doc, command));
  const node = doc.find((n) => n.id === selected) ?? doc[0];

  return (
    <DemoFrame
      title="Undo stack playground"
      instructions="Add nodes, drag a slider, then press Undo. One whole drag undoes in one step because of coalescing."
    >
      <Toolbar label="Commands">
        <Button
          size="sm"
          onClick={() => {
            const label = NAMES[(nextId - 1) % NAMES.length] ?? 'Node';
            run(addNode({ id: nextId, label: `${label} #${nextId}`, x: 10 }));
            setSelected(nextId);
            setNextId(nextId + 1);
          }}
        >
          Add node
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!node}
          onClick={() => {
            if (!node) return;
            run(removeNode(node, doc.indexOf(node)));
          }}
        >
          Remove selected
        </Button>
        <Button size="sm" variant="secondary" disabled={!history.canUndo()} onClick={() => setDoc(history.undo(doc))}>
          Undo
        </Button>
        <Button size="sm" variant="secondary" disabled={!history.canRedo()} onClick={() => setDoc(history.redo(doc))}>
          Redo
        </Button>
      </Toolbar>

      <ul className="grid gap-2" aria-label="Nodes">
        {doc.length === 0 ? <li className="text-sm text-muted-foreground">No nodes. Add one, or undo.</li> : null}
        {doc.map((n) => (
          <li key={n.id} className="grid gap-1 rounded-md border bg-background p-2">
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="command-demo-selected"
                id={`command-node-${n.id}`}
                checked={selected === n.id}
                onChange={() => setSelected(n.id)}
              />
              <Label htmlFor={`command-node-${n.id}`}>{n.label}</Label>
              <Badge tone="outline">x = {n.x}</Badge>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={n.x}
              aria-label={`Position of ${n.label}`}
              onChange={(e) => run(moveNode(n.id, n.x, Number(e.target.value)))}
              // WHY: releasing the slider ends the drag, so the next drag is a new undo step.
              onPointerUp={() => history.breakCoalescing()}
              onKeyUp={() => history.breakCoalescing()}
            />
          </li>
        ))}
      </ul>

      <LogView label="Undo stack (newest last)" lines={history.undoLabels()} empty="Empty: nothing to undo." />
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Command pattern</strong> turns a request into an object. Because it is an object, you can store it,
        queue it, log it, send it, or run it later. For undo, the object also knows how to <code>revert</code> itself.
        Undo then becomes simple: keep a stack of commands, pop the last one, and call <code>revert</code>.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>createHistory</code> in <code>packages/domain/src/history</code> is generic: it does not know about
          pipelines or segments. The pipeline canvas, the segment builder and the identity graph explorer each create
          one history and write their own commands.
        </li>
        <li>
          <code>features/pipelines/model/commands.ts</code> has one command per canvas edit: add, delete, move, connect,
          rename and more. Moves use a <code>coalesceKey</code>.
        </li>
        <li>A new command clears the redo stack, because the old future no longer makes sense.</li>
        <li>
          <strong>Coalescing</strong>: commands with the same <code>coalesceKey</code> inside a short window merge into
          one step. A drag sends 60 moves but undoes as one.
        </li>
        <li>
          <code>maxDepth</code> limits memory in long sessions.
        </li>
      </ul>
      <Compare
        beforeNote="Snapshots of the whole state on every change. Simple, but heavy for a big canvas, and the UI code decides what undo means."
        before={`const [past, setPast] = useState<Doc[]>([]);
function onChange(next: Doc) {
  setPast([...past, doc]);  // copy of everything
  setDoc(next);
}
function undo() {
  setDoc(past.at(-1)!);
  setPast(past.slice(0, -1));
}`}
        afterNote="Each change is a small command. The history engine is generic and fully unit tested."
        after={`const move = (id, from, to): Command<Doc> => ({
  label: 'Move node',
  coalesceKey: \`move-\${id}\`,
  apply: (d) => setX(d, id, to),
  revert: (d) => setX(d, id, from),
});
doc = history.execute(doc, move(1, 10, 40));
doc = history.undo(doc);`}
      />
      <CodeBlock
        title="Macro command (combineCommands): two commands merge into one, and undo runs newest first"
        code={`revert: (state) => first.revert(second.revert(state)) // undo newest first`}
      />
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/command',
  track: 'patterns',
  title: 'Command pattern (undo and redo)',
  summary: 'Turn each change into an object with apply and revert, and undo/redo becomes a stack walk.',
  sayIt: 'Each change is an object that can apply and revert itself, so undo is just walking a stack.',
  order: 10,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/history/history.ts',
      note: 'createHistory, coalescing, maxDepth and combineCommands.',
    },
    { path: 'packages/domain/src/history/history.test.ts', note: 'Unit tests for undo, redo and merging.' },
    {
      path: 'apps/portal/src/features/pipelines/model/commands.ts',
      note: 'Every undoable canvas edit written as a command with apply and revert.',
    },
    {
      path: 'apps/portal/src/features/pipelines/store.ts',
      note: 'The canvas store: run(command), undo, redo and breakCoalescing after a drag.',
    },
    {
      path: 'apps/portal/src/features/segments/store.ts',
      note: 'The segment builder uses the same engine with its own commands.',
    },
  ],
  questions: [
    {
      q: 'How would you build undo and redo in a React app?',
      a: 'I would model each change as a command with apply and revert. A history keeps two stacks: past and future. Undo pops from past, calls revert and pushes onto future; redo does the opposite. A new change clears the future stack. I keep the engine outside React, so it is pure and easy to unit test.',
      pocket: 'Commands with apply/revert on two stacks; a new change clears redo.',
    },
    {
      q: 'Commands or snapshots: which is better?',
      a: 'Snapshots copy the whole state on every change. They are very simple and safe, and with immutable data the copies share structure. But for a big canvas or long sessions they use more memory. Commands store only the change, which is small, but each one needs a correct revert. I choose snapshots for small state and commands for large or collaborative state.',
      pocket: 'Snapshots are simple; commands are small but need a correct revert.',
    },
    {
      q: 'A user drags a node and it creates 60 undo steps. How do you fix it?',
      a: 'I use coalescing. Commands with the same key that arrive within a short window merge into one step. When the pointer is released I break the merge, so the next drag starts a new step. Atlas does this with coalesceKey and breakCoalescing.',
      pocket: 'Merge same-key commands in a time window; break on pointer up.',
    },
    {
      q: 'Is the Command pattern only for undo?',
      a: 'No. The core idea is that a request becomes a plain object. An object can be queued, logged, retried, sent to a server or replayed later. A Redux action is close to a command, but it has no revert, so undo needs more work there. Undo is the most common front-end use, because each command can also store how to reverse itself.',
      pocket: 'A request as an object: queue, log, replay, and with revert, undo.',
    },
  ],
});

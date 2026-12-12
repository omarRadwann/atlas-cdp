/**
 * WHAT   Lesson: the Factory + Registry pattern, shown as a node palette you can extend at run time.
 * WHY    "How do you add a new type without editing the core?" is the open/closed question.
 *        Atlas answers it twice: pipeline node kinds and segment field types are registered, not hard-coded.
 * TOPIC  Factory function; registry (a map of kind -> definition); open/closed principle.
 * HOW    A registry maps a kind id to `{ label, defaultConfig, render }`. `createNode(registry, kind)`
 *        is the factory: it looks the kind up and builds a node from its defaults. The palette and
 *        the node cards read only the registry. A button registers a new kind and it shows up
 *        in the palette, with no change to `createNode`, the palette or the cards.
 * TRADE-OFF  Look-ups by string are less checked than a `switch` on a closed union. Run-time
 *        registration (this demo) is for open sets such as plugins. Atlas's own registries are closed
 *        sets keyed by a union (`Record<NodeKind, ...>`), so the compiler still finds a missing entry.
 * SAY IT "A registry turns 'add a type' from editing the core into adding one entry."
 * SEE    packages/domain/src/pipelines/catalogue.ts, apps/portal/src/features/segments/field-registry.ts,
 *        apps/portal/src/app/features/registry.ts, learn/solid/open-closed
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button } from '@atlas/ui';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Toolbar } from '../../components/index.ts';

// ---- The pattern: a registry of kinds and a factory ----------------------------------------

type Config = Readonly<Record<string, string | number>>;

interface NodeKind {
  readonly label: string;
  readonly defaultConfig: Config;
  readonly render: (config: Config) => ReactNode;
}

interface NodeInstance {
  readonly id: number;
  readonly kind: string;
  readonly config: Config;
}

/** Reads a config value for display (keys are plain strings, so index access is needed). */
function val(config: Config, key: string): string | number {
  return config[key] ?? '';
}

type KindMap = ReadonlyMap<string, NodeKind>;

interface Registry {
  readonly register: (kindId: string, kind: NodeKind) => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => KindMap;
}

function createRegistry(initial: Readonly<Record<string, NodeKind>>): Registry {
  let kinds: KindMap = new Map(Object.entries(initial));
  const listeners = new Set<() => void>();
  return {
    register(kindId, kind) {
      // WHY fail loudly: two plugins with the same id would silently replace each other.
      if (kinds.has(kindId)) throw new Error(`Node kind "${kindId}" is already registered`);
      // WHY a new Map: useSyncExternalStore needs a new reference to notice the change.
      kinds = new Map([...kinds, [kindId, kind]]);
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => kinds,
  };
}

/** The factory. It never mentions a concrete kind: it only reads the registry. */
function createNode(kinds: KindMap, kindId: string, id: number): NodeInstance {
  const kind = kinds.get(kindId);
  if (!kind) throw new Error(`Unknown node kind "${kindId}"`);
  // WHY copy: each node gets its own config object, so editing one never changes the defaults.
  return { id, kind: kindId, config: { ...kind.defaultConfig } };
}

// ---- Invented kinds -------------------------------------------------------------------------

const BUILT_IN: Readonly<Record<string, NodeKind>> = {
  source: {
    label: 'Source',
    defaultConfig: { stream: 'web-events' },
    render: (c) => <>Reads from {val(c, 'stream')}</>,
  },
  filter: {
    label: 'Filter',
    defaultConfig: { field: 'country', equals: 'EG' },
    render: (c) => (
      <>
        Keeps rows where {val(c, 'field')} = {val(c, 'equals')}
      </>
    ),
  },
  destination: {
    label: 'Destination',
    defaultConfig: { target: 'warehouse' },
    render: (c) => <>Writes to {val(c, 'target')}</>,
  },
};

// Kinds the reader can "install". They live outside the registry until a button registers them.
const EXTRA_KINDS: Readonly<Record<string, NodeKind>> = {
  delay: {
    label: 'Delay',
    defaultConfig: { minutes: 15 },
    render: (c) => <>Waits {val(c, 'minutes')} minutes</>,
  },
  webhook: {
    label: 'Webhook',
    defaultConfig: { url: 'https://example.test/hook', retries: 3 },
    render: (c) => (
      <>
        Posts to {val(c, 'url')}, retries {val(c, 'retries')}
      </>
    ),
  },
};

// ---- UI that reads only the registry --------------------------------------------------------

function NodeCard({ node, kinds }: { node: NodeInstance; kinds: KindMap }) {
  const kind = kinds.get(node.kind);
  return (
    <li className="grid list-none gap-1 rounded-md border bg-background p-2 text-sm">
      <Badge tone="outline">{kind?.label ?? `Unknown: ${node.kind}`}</Badge>
      <span>{kind ? kind.render(node.config) : 'No renderer registered.'}</span>
    </li>
  );
}

function Demo() {
  const [registry] = useState(() => createRegistry(BUILT_IN));
  const kinds = useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const [nodes, setNodes] = useState<readonly NodeInstance[]>([]);
  const [nextId, setNextId] = useState(1);

  const addNode = (kindId: string) => {
    setNodes([...nodes, createNode(kinds, kindId, nextId)]);
    setNextId(nextId + 1);
  };

  return (
    <DemoFrame
      title="Register a node kind at run time"
      instructions="Click a palette button to create a node. Then install the Delay or Webhook kind and watch the palette grow. createNode and the cards do not change."
    >
      <Toolbar label="Install kinds (registers an entry)">
        {Object.entries(EXTRA_KINDS).map(([kindId, kind]) => (
          <Button
            key={kindId}
            size="sm"
            variant="outline"
            disabled={kinds.has(kindId)}
            onClick={() => registry.register(kindId, kind)}
          >
            {kinds.has(kindId) ? `${kind.label} installed` : `Register "${kind.label}"`}
          </Button>
        ))}
      </Toolbar>

      <Toolbar label="Palette (built from the registry)">
        {[...kinds].map(([kindId, kind]) => (
          <Button key={kindId} size="sm" variant="secondary" onClick={() => addNode(kindId)}>
            Add {kind.label}
          </Button>
        ))}
      </Toolbar>
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {kinds.size} kinds registered. {nodes.length} nodes created.
      </p>

      <ul aria-label="Created nodes" className="grid gap-2 sm:grid-cols-2">
        {nodes.length === 0 ? <li className="list-none text-sm text-muted-foreground">No nodes yet.</li> : null}
        {nodes.map((node) => (
          <NodeCard key={node.id} node={node} kinds={kinds} />
        ))}
      </ul>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A <strong>factory</strong> is a function that builds an object so the caller does not need to know the exact
        type. A <strong>registry</strong> is the lookup table behind it: a map from an id to a definition. Put them
        together and you can add a new kind by adding one entry.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <strong>Pipeline node kinds</strong>: <code>catalogue.ts</code> in <code>@atlas/domain/pipelines</code> is a
          list of node kind specs (ports, a zod config schema with defaults). <code>createCatalogue</code> is a factory
          that builds a lookup object from that list. <code>defaultConfig(kind)</code> builds the settings of a new
          node, and the canvas store calls it when you add a node.
        </li>
        <li>
          <code>registry/presentation.ts</code> maps each kind to an icon with a{' '}
          <code>Record&lt;NodeKind, LucideIcon&gt;</code>. A new kind without an icon is a compile error.
        </li>
        <li>
          <strong>Segment field types</strong>: <code>FIELD_TYPE_REGISTRY</code> in{' '}
          <code>segments/field-registry.ts</code> maps each field type to its operators, icon and value editor.
        </li>
        <li>
          <code>app/features/registry.ts</code> finds every feature folder with a glob and validates its{' '}
          <code>FeatureManifest</code>. The Learn hub does the same for every <code>*.lesson.tsx</code> file.
        </li>
      </ul>
      <p>
        One difference from the demo: Atlas&apos;s node kinds and field types are a <em>closed</em> set, fixed at build
        time and typed as a union. The demo registers kinds at run time, which is what a plugin system needs.
      </p>
      <Compare
        beforeNote="Every new kind edits the factory, the palette and the renderer. Easy to forget one."
        before={`function createNode(kind: string) {
  switch (kind) {
    case 'source': return { kind, config: { stream: 'web' } };
    case 'filter': return { kind, config: { field: 'country' } };
    // add 'delay' here...
  }
}
// ...and in Palette.tsx, and in NodeCard.tsx`}
        afterNote="One entry holds label, defaults and renderer. The factory and the UI read the registry."
        after={`const kinds = new Map<string, NodeKind>();
kinds.set('delay', {
  label: 'Delay',
  defaultConfig: { minutes: 15 },
  render: (c) => <>Waits {c.minutes} minutes</>,
});
const node = createNode(kinds, 'delay', 1);`}
      />
      <CodeBlock
        title="The factory only reads the registry"
        code={`function createNode(kinds: KindMap, kindId: string, id: number) {
  const kind = kinds.get(kindId);
  if (!kind) throw new Error(\`Unknown node kind "\${kindId}"\`);
  return { id, kind: kindId, config: { ...kind.defaultConfig } };
}`}
      />
      <p>
        <strong>Pitfall:</strong> a registry gives up compile-time exhaustiveness. A typo in a kind id is found at run
        time. Keep ids in one place and validate them when a saved document is loaded.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/factory-registry',
  track: 'patterns',
  title: 'Factory and registry (add a type without touching the core)',
  summary: 'A map of kinds plus a factory function lets you add node types by registering them, with no core edits.',
  sayIt: 'A registry turns "add a type" from editing the core into adding one entry.',
  order: 50,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/pipelines/catalogue.ts',
      note: 'The node kind registry, createCatalogue and defaultConfig.',
    },
    {
      path: 'apps/portal/src/features/pipelines/registry/presentation.ts',
      note: 'Icons per node kind: a Record keyed by the NodeKind union.',
    },
    {
      path: 'apps/portal/src/features/segments/field-registry.ts',
      note: 'FIELD_TYPE_REGISTRY: operators and value editor per field type.',
    },
    {
      path: 'apps/portal/src/app/features/registry.ts',
      note: 'A glob-based registry of feature manifests, validated at start-up.',
    },
    { path: 'apps/portal/src/features/learn/registry.ts', note: 'The Learn hub finds every lesson file the same way.' },
  ],
  questions: [
    {
      q: 'What is the Factory pattern and why use it?',
      a: 'A factory is a function that creates objects so the caller does not need to know the concrete type or how to build it. The caller says what it wants, such as a node kind, and gets a ready object with the right defaults. This keeps creation rules in one place. It also makes it easy to change how objects are built later.',
      pocket: 'A function that builds the right object so callers do not need the details.',
    },
    {
      q: 'How does a registry support the open/closed principle?',
      a: 'Open/closed means code is open for extension and closed for modification. With a registry, a new kind is a new entry in a map, and the factory, the palette and the renderer keep working without edits. In Atlas, adding a feature is adding a folder, because a glob collects the manifests. The core code never has to list the features by name.',
      pocket: 'New kinds are new entries; the core code does not change.',
    },
    {
      q: 'When would you choose a switch on a union instead of a registry?',
      a: 'When the set of kinds is small, closed and known at compile time. A switch with assertNever fails the build if I forget a case, which a string-keyed registry cannot do. For an open set, like plugins, I use a registry with run-time checks. There is also a middle way that Atlas uses: a registry typed as a Record keyed by the union. Then the compiler still reports a missing entry, and the core code does not grow a long switch.',
      pocket: 'Closed set: switch or a Record keyed by the union. Open set: run-time registry.',
    },
  ],
});

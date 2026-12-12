/**
 * WHAT   Lesson: the Open/closed principle, shown with a field-type registry for filters.
 * WHY    Atlas adds features, pipeline node kinds and segment field types by registering them.
 *        Interviewers ask "how do you add a new type without editing the core?".
 * TOPIC  SOLID: O (open for extension, closed for modification); registries; plugins.
 * HOW    The core filter editor never names a field type. It asks a registry for the editor of
 *        the field's type. The demo starts with "text" and "number" types; buttons register
 *        "yes/no" and "date" types at run time. The core code and its edit count stay the same.
 *        A switch shows the "before" design, where each new type needs an edit in the core switch.
 * TRADE-OFF  A registry is indirect: you cannot read every case in one switch, and a missing
 *        registration fails at run time, so we show a clear fallback.
 * SAY IT "New behaviour comes in by registering a new piece, not by editing a switch in the core."
 * SEE    apps/portal/src/app/features/registry.ts, packages/domain/src/pipelines/catalogue.ts,
 *        apps/portal/src/features/segments/field-registry.ts, learn/patterns/factory-registry
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Input, Switch, Label } from '@atlas/ui';
import { useId, useState, type ComponentType } from 'react';
import { defineLesson } from '../../types.ts';
import { Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

/** What every field type plugin must provide. The core depends only on this. */
interface FieldTypePlugin {
  readonly label: string;
  readonly Editor: ComponentType<{ id: string; value: string; onChange: (value: string) => void }>;
  readonly describe: (value: string) => string;
}

// Plugins live at module scope: their components are stable, so editors do not remount.
const TextEditor: FieldTypePlugin['Editor'] = ({ id, value, onChange }) => (
  <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
);
const NumberEditor: FieldTypePlugin['Editor'] = ({ id, value, onChange }) => (
  <Input id={id} type="number" value={value} onChange={(e) => onChange(e.target.value)} />
);
const BooleanEditor: FieldTypePlugin['Editor'] = ({ id, value, onChange }) => (
  <Switch id={id} checked={value === 'true'} onCheckedChange={(checked) => onChange(String(checked))} />
);
const DateEditor: FieldTypePlugin['Editor'] = ({ id, value, onChange }) => (
  <Input id={id} type="date" value={value} onChange={(e) => onChange(e.target.value)} />
);

const BUILT_IN: Record<string, FieldTypePlugin> = {
  text: { label: 'Text', Editor: TextEditor, describe: (v) => `contains "${v}"` },
  number: { label: 'Number', Editor: NumberEditor, describe: (v) => `is at least ${v === '' ? '?' : v}` },
};
const EXTRA: Record<string, FieldTypePlugin> = {
  boolean: { label: 'Yes / no', Editor: BooleanEditor, describe: (v) => (v === 'true' ? 'is yes' : 'is no') },
  date: { label: 'Date', Editor: DateEditor, describe: (v) => `is after ${v === '' ? '?' : v}` },
};

interface Field {
  readonly name: string;
  readonly type: string;
}
const FIELDS: readonly Field[] = [
  { name: 'City', type: 'text' },
  { name: 'Orders', type: 'number' },
  { name: 'Has consent', type: 'boolean' },
  { name: 'Last seen', type: 'date' },
];

/**
 * The CORE editor: closed for modification. It never names a type.
 * WHY a prop for the registry: the demo owns the registry, so two demos never share state.
 */
function FilterRow({ field, registry }: { field: Field; registry: Readonly<Record<string, FieldTypePlugin>> }) {
  const id = useId();
  const [value, setValue] = useState('');
  const plugin = registry[field.type];
  if (!plugin) {
    // A clear fallback: a missing registration must not crash the page.
    return (
      <li className="flex flex-wrap items-center gap-2 rounded-md border border-dashed p-2 text-sm">
        <strong>{field.name}</strong>
        <Badge tone="warning">no editor registered for &quot;{field.type}&quot;</Badge>
      </li>
    );
  }
  const { Editor } = plugin;
  return (
    <li className="grid gap-1 rounded-md border bg-background p-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor={id}>{field.name}</Label>
        <Badge tone="outline">{plugin.label}</Badge>
      </div>
      <Editor id={id} value={value} onChange={setValue} />
      <span className="text-xs text-muted-foreground">
        Rule: {field.name} {plugin.describe(value)}
      </span>
    </li>
  );
}

function Demo() {
  const switchId = useId();
  const [registry, setRegistry] = useState<Readonly<Record<string, FieldTypePlugin>>>(BUILT_IN);
  const [closedDesign, setClosedDesign] = useState(true);
  const registered = Object.keys(registry);
  const extraCount = registered.length - Object.keys(BUILT_IN).length;

  const register = (type: string) => {
    const plugin = EXTRA[type];
    if (plugin) setRegistry({ ...registry, [type]: plugin });
  };

  return (
    <DemoFrame
      title="Register a field type"
      instructions="Register the yes/no and date types. The filter editor gains new editors, and the core file is never edited. Switch to the switch-statement design to compare."
    >
      <Toolbar label="Plugins">
        <Button size="sm" disabled={'boolean' in registry} onClick={() => register('boolean')}>
          Register yes/no type
        </Button>
        <Button size="sm" disabled={'date' in registry} onClick={() => register('date')}>
          Register date type
        </Button>
        <Button size="sm" variant="outline" disabled={extraCount === 0} onClick={() => setRegistry(BUILT_IN)}>
          Reset
        </Button>
        <span className="flex items-center gap-2">
          <Switch id={switchId} checked={closedDesign} onCheckedChange={setClosedDesign} />
          <Label htmlFor={switchId}>Registry design (off = switch statement)</Label>
        </span>
      </Toolbar>
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Types registered" value={registered.length} />
        <Stat
          label="Edits to the core file"
          value={closedDesign ? 0 : extraCount}
          tone={closedDesign ? 'good' : extraCount > 0 ? 'bad' : undefined}
        />
      </div>
      {!closedDesign && extraCount > 0 ? (
        <p className="text-sm text-danger">
          In the switch design, each new type meant opening <code>FilterRow.tsx</code> and adding a <code>case</code>.
          Every edit can break the existing cases, and two teams editing the same switch get merge conflicts.
        </p>
      ) : null}
      <ul className="grid gap-2 sm:grid-cols-2" aria-label="Filters">
        {FIELDS.map((field) => (
          <FilterRow key={field.name} field={field} registry={registry} />
        ))}
      </ul>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Open/closed principle</strong>: a module should be <em>open for extension</em> (you can add
        behaviour) but <em>closed for modification</em> (you do not edit its tested code to do it). In React this
        usually means a <strong>registry</strong> or <strong>composition</strong> (children, render props, slots)
        instead of a growing <code>switch</code> or <code>if</code> chain.
      </p>
      <h3>Where Atlas does it</h3>
      <ul>
        <li>
          <strong>Features</strong>: the shell finds every <code>features/*/index.ts</code> by glob. A new product is a
          new folder; the router, sidebar and command palette are not edited.
        </li>
        <li>
          <strong>Lessons</strong>: this page itself. A new lesson is a new <code>*.lesson.tsx</code> file.
        </li>
        <li>
          <strong>Pipeline node kinds</strong>: a new kind is one entry in <code>catalogue.ts</code> plus an icon in{' '}
          <code>registry/presentation.ts</code> and its labels in the locale files. The canvas, the node component, the
          config form and the validator are not edited, because they all read the catalogue.
        </li>
        <li>
          <strong>Segment field types</strong>: one entry in <code>FIELD_TYPE_REGISTRY</code> holds the operators, icon
          and value editor of a type.
        </li>
        <li>
          <strong>Identity graph layouts</strong>: a new layout is one new file and one line in{' '}
          <code>layout/registry.ts</code>.
        </li>
      </ul>
      <p>
        Be honest about the limit: adding a node kind still edits one list file. Open/closed does not mean &quot;zero
        edits&quot;; it means the edit is an addition in one known place, and no working logic is changed.
      </p>
      <Compare
        beforeNote="Every new field type edits the core component. The switch grows and every case is at risk."
        before={`function FilterEditor({ field }) {
  switch (field.type) {
    case 'text':   return <TextInput />;
    case 'number': return <NumberInput />;
    case 'date':   return <DatePicker />;  // edit #1
    case 'bool':   return <Toggle />;      // edit #2
  }
}`}
        afterNote="The core asks the registry. A new type is one new file that registers itself."
        after={`// core (never edited)
const { Editor } = fieldTypes[field.type];
return <Editor value={v} onChange={set} />;

// date-field.ts (new file)
fieldTypes.date = { label: 'Date', Editor: DatePicker };`}
      />
      <p>
        Watch the trade-off: a <code>switch</code> over a discriminated union gets compile-time exhaustiveness checks.
        With a registry, type the map as <code>Record&lt;FieldType, Plugin&gt;</code> so the compiler still tells you
        when a type has no plugin.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'solid/open-closed',
  track: 'solid',
  title: 'O: Open/closed',
  summary: 'Add a feature, node kind or field type by registering it, without editing the tested core.',
  sayIt: 'New behaviour comes in by registering a new piece, not by editing a switch in the core.',
  order: 20,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/app/features/registry.ts',
      note: 'Features are discovered by glob; the shell is never edited.',
    },
    {
      path: 'apps/portal/src/shared/feature/manifest.ts',
      note: 'The FeatureManifest contract every feature fills in.',
    },
    { path: 'apps/portal/src/features/learn/registry.ts', note: 'Lessons self-register the same way.' },
    {
      path: 'packages/domain/src/pipelines/catalogue.ts',
      note: 'Node kinds as data: add an entry, no canvas or form code changes.',
    },
    {
      path: 'apps/portal/src/features/segments/field-registry.ts',
      note: 'Field-type registry: operators and value editor per type.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/layout/registry.ts',
      note: 'A new layout is one file plus one registry line.',
    },
  ],
  questions: [
    {
      q: 'What is the open/closed principle, and how does it look in React?',
      a: 'It says code should be open for extension but closed for modification. You add new behaviour without editing code that already works and is tested. In React I do it with composition, like children and slots, and with registries that map a type to a component. The core component looks up the piece it needs and never names the cases. Atlas registers features, lessons and node kinds this way.',
      pocket: 'Extend by adding and registering, not by editing the core.',
    },
    {
      q: 'Is a switch statement over types always bad?',
      a: 'No. A switch over a discriminated union is short, easy to read, and the compiler checks that every case is handled. It is fine when the set of cases is small and owned by one team. It becomes a problem when many teams keep adding cases, because every change edits the same file. Then a registry or plugin map scales better.',
      pocket: 'A switch is fine for a small closed set; use a registry when cases keep growing.',
    },
    {
      q: 'How do you keep type safety with a registry?',
      a: 'I type the registry as a Record from a union of type names to a plugin interface. Then a missing entry is a compile error. If plugins register at run time, I add a clear fallback for unknown types and a test that every known type has a plugin. The plugin interface is small, so adding a type is easy to get right.',
      pocket: 'Record<TypeName, Plugin> plus a runtime fallback and a test.',
    },
  ],
});

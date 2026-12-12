/**
 * WHAT   Lesson: `cva` (class-variance-authority) variants, and how they become typed props.
 * WHY    Every Atlas primitive (Button, Badge) has a fixed set of variants. Reading `cva` well
 *        means you can explain "a style table that the compiler checks".
 * TOPIC  Design system: cva variants; `VariantProps`; `tailwind-merge` through `cn`.
 * HOW    The demo calls the REAL `buttonVariants` from @atlas/ui with the variant and size you pick,
 *        shows the class string it returns, and renders the real Button. A second part builds a
 *        20-line `miniCva` with full type inference, so you see there is no magic.
 * TRADE-OFF  Variants limit freedom on purpose; one-off changes go through `className`, and `cn`
 *        (tailwind-merge) makes sure the later class wins.
 * SAY IT "cva turns a table of class names into typed props, so an unknown variant does not compile."
 * SEE    packages/ui/src/components/button.tsx, packages/ui/src/components/badge.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, Input, Label, Select, buttonVariants, cn } from '@atlas/ui';
import { Send } from 'lucide-react';
import { useId, useState } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'link';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const VARIANTS: readonly ButtonVariant[] = ['primary', 'secondary', 'outline', 'ghost', 'danger', 'link'];
const SIZES: readonly ButtonSize[] = ['sm', 'md', 'lg', 'icon'];

// ---------------------------------------------------------------------------------------------
// miniCva: a tiny version of cva, to show how the types are inferred from the table.
// ---------------------------------------------------------------------------------------------
type VariantTable = Record<string, Record<string, string>>;
/** Props of a table: for each variant name, one of its option keys. */
type MiniVariantProps<T extends VariantTable> = { [K in keyof T]?: keyof T[K] };

/**
 * Builds a class function from a base and a variant table.
 * @example const tag = miniCva('px-2', { tone: { info: 'bg-primary-soft' } }, { tone: 'info' }); tag({ tone: 'info' })
 */
function miniCva<const T extends VariantTable>(base: string, variants: T, defaults: MiniVariantProps<T>) {
  return (props: MiniVariantProps<T> = {}): string => {
    const classes = [base];
    for (const name of Object.keys(variants) as (keyof T)[]) {
      const chosen = props[name] ?? defaults[name];
      // WHY a String() call: keys of T[K] may be number | symbol in theory; our tables use strings.
      if (chosen !== undefined) classes.push(variants[name]?.[String(chosen)] ?? '');
    }
    return classes.join(' ');
  };
}

const tag = miniCva(
  'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
  {
    tone: {
      info: 'border-transparent bg-primary-soft text-primary-soft-foreground',
      alert: 'border-transparent bg-danger-soft text-danger',
      plain: 'text-foreground',
    },
    shape: { pill: 'rounded-full', square: 'rounded-sm' },
  },
  { tone: 'plain', shape: 'pill' },
);
type TagProps = NonNullable<Parameters<typeof tag>[0]>;
// Compile-time proof: the inferred props are exactly the keys of the table.
// `pnpm typecheck` fails if the second line ever starts to compile.
const TAG_TYPE_CHECKS: readonly TagProps[] = [
  { tone: 'alert', shape: 'square' },
  // @ts-expect-error -- 'warning' is not a key of the tone table, so this must not compile.
  { tone: 'warning' },
];

function Demo() {
  const [variant, setVariant] = useState<ButtonVariant>('primary');
  const [size, setSize] = useState<ButtonSize>('md');
  const [extra, setExtra] = useState('');
  const [tone, setTone] = useState<'info' | 'alert' | 'plain'>('info');
  const [shape, setShape] = useState<'pill' | 'square'>('pill');
  const extraId = useId();

  const raw = buttonVariants({ variant, size });
  const merged = cn(raw, extra);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <span className="text-sm font-medium">variant</span>
          <Select<ButtonVariant>
            aria-label="Button variant"
            value={variant}
            onValueChange={setVariant}
            options={VARIANTS.map((value) => ({ value, label: value }))}
          />
        </div>
        <div className="grid gap-1">
          <span className="text-sm font-medium">size</span>
          <Select<ButtonSize>
            aria-label="Button size"
            value={size}
            onValueChange={setSize}
            options={SIZES.map((value) => ({ value, label: value }))}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={extraId}>className (one-off override)</Label>
          <Input
            id={extraId}
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            placeholder="e.g. px-10 rounded-full"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button variant={variant} size={size} className={extra} aria-label={size === 'icon' ? 'Send' : undefined}>
          {size === 'icon' ? <Send aria-hidden /> : 'Live Button'}
        </Button>
      </div>

      <CodeBlock title={`buttonVariants({ variant: '${variant}', size: '${size}' })`} language="text" code={raw} />
      {extra ? (
        <CodeBlock
          title={`cn(that, '${extra}') — tailwind-merge drops the losing classes`}
          language="text"
          code={merged}
        />
      ) : null}

      <div className="grid gap-2 border-t pt-4">
        <p className="text-sm font-medium">Our own miniCva (code below), with its inferred props:</p>
        <div className="flex flex-wrap gap-3" role="group" aria-label="Tag options">
          {(['info', 'alert', 'plain'] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={tone === value ? 'primary' : 'outline'}
              aria-pressed={tone === value}
              onClick={() => setTone(value)}
            >
              tone: {value}
            </Button>
          ))}
          {(['pill', 'square'] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={shape === value ? 'primary' : 'outline'}
              aria-pressed={shape === value}
              onClick={() => setShape(value)}
            >
              shape: {value}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={tag({ tone, shape })}>A tag</span>
          <span className={tag(TAG_TYPE_CHECKS[0])}>Typed example: alert + square</span>
        </div>
        <CodeBlock title="tag({ tone, shape })" language="text" code={tag({ tone, shape })} />
      </div>
      <Callout tone="tip">
        Try <code>px-10</code> in the className box: the result no longer contains the variant&apos;s <code>px-4</code>.
        That is <code>tailwind-merge</code> inside <code>cn</code>. Without it both classes stay and the CSS order
        decides.
      </Callout>
      <Badge tone="outline" className="justify-self-start">
        Type check: <code>tag(&#123; tone: &apos;warning&apos; &#125;)</code> does not compile (see @ts-expect-error in
        the source).
      </Badge>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        <code>cva</code> takes a <strong>base</strong> class string and a <strong>table of variants</strong>. It returns
        a function: give it <code>{'{ variant, size }'}</code> and it returns the class string. Defaults fill in what
        you do not pass.
      </p>
      <CodeBlock
        title="packages/ui/src/components/button.tsx (shortened)"
        highlight={[1, 10, 11]}
        code={`export const buttonVariants = cva('inline-flex items-center rounded-md ...', {
  variants: {
    variant: { primary: 'bg-primary text-primary-foreground', outline: 'border bg-background', /* ... */ },
    size: { sm: 'h-8 px-3 text-xs', md: 'h-9 px-4', lg: 'h-10 px-6', icon: 'size-9' },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
});

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> &   // -> { variant?: 'primary' | ...; size?: 'sm' | ... }
  { asChild?: boolean };`}
      />
      <h3>Where the types come from</h3>
      <p>
        <code>VariantProps</code> is a mapped type over the variant table: for each variant name it gives a union of the
        option keys. That is why <code>variant=&quot;primry&quot;</code> is a compile error. The demo builds the same
        idea in <code>miniCva</code>: a <code>const</code> type parameter keeps the literal keys, and a mapped type{' '}
        <code>{'{ [K in keyof T]?: keyof T[K] }'}</code> turns them into props.
      </p>
      <h3>Overrides</h3>
      <p>
        Every component accepts <code>className</code> and passes it through <code>cn</code>, which is <code>clsx</code>{' '}
        plus <code>tailwind-merge</code>. Merge knows that <code>px-10</code> and <code>px-4</code> conflict and keeps
        the last one. Without it, the winner depends on the order of rules in the CSS file, not on the order in your
        string.
      </p>
      <Callout tone="pitfall">
        Do not build class names from pieces, like <code>{'`bg-${tone}`'}</code>. Tailwind scans source files for
        complete class names, so a built string is never generated. A cva table lists every class in full.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'design-system/cva-variants',
  track: 'design-system',
  order: 2,
  title: 'cva variants',
  summary:
    'A cva table maps variant names to Tailwind classes and gives typed props, so the compiler rejects an unknown variant.',
  sayIt:
    'cva turns a style table into a typed function: the variant names become union props, and cn with tailwind-merge handles one-off overrides.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/ui/src/components/button.tsx', note: '`buttonVariants` and `VariantProps` in ButtonProps.' },
    { path: 'packages/ui/src/components/badge.tsx', note: 'A smaller cva table with a `tone` variant.' },
    { path: 'packages/ui/src/lib/cn.ts', note: '`cn` = clsx + tailwind-merge.' },
  ],
  questions: [
    {
      q: 'What problem does cva solve, compared with writing conditional class names by hand?',
      a: 'Hand-written conditions spread the styling rules over many ternaries, and nothing checks that a variant name exists. cva puts all variants of a component in one table, with defaults and compound variants. It returns a function, so the same classes can be used by a Button and by a link styled as a button. With VariantProps the table becomes typed props. The result is consistent styling and compile-time checks.',
      pocket: 'One typed style table per component instead of scattered ternaries.',
    },
    {
      q: 'How does VariantProps get its types?',
      a: 'cva is generic over the variant table, and the table is inferred with its literal keys. VariantProps<typeof fn> reads that table type from the function. It maps each variant name to an optional union of its option keys, plus null. So variant becomes "primary" | "secondary" | ... and any other string is an error. It is a mapped type over keyof the table.',
      pocket: 'A mapped type over the inferred table turns option keys into union props.',
    },
    {
      q: 'Why does cn use tailwind-merge?',
      a: 'Two Tailwind classes for the same property, like px-4 and px-10, can both end up in one class string. In CSS the winner is the rule that comes later in the stylesheet, not the class that comes later in the string. tailwind-merge understands Tailwind groups and removes the earlier conflicting class. That makes className overrides predictable: the caller always wins.',
      pocket: 'tailwind-merge removes conflicting classes so the override really wins.',
    },
  ],
});

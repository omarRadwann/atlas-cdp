/**
 * WHAT   Lesson: design tokens as CSS variables, light and dark themes, and how Tailwind v4 maps them.
 * WHY    Every Atlas component uses token names ("primary", "muted"), never raw colours. Knowing the
 *        chain token -> Tailwind theme -> utility class explains how theming works without a rebuild.
 * TOPIC  Design system: semantic tokens; CSS custom properties and inheritance; `@theme inline`.
 * HOW    The demo has a local "preview" box. A switch adds the `dark` class to that box only, and
 *        two inputs override `--brand` and `--radius-md` on that box only. A second switch
 *        re-declares `--primary` on the box, to show that `var()` is resolved where it is declared.
 *        After each change an effect reads the RESOLVED values with getComputedStyle.
 * TRADE-OFF  Semantic tokens add one level of naming between a colour and its use; in return a
 *        theme or brand is one place to change.
 * SAY IT "Components use semantic tokens; a theme only redefines the tokens, so nothing is rebuilt."
 * SEE    packages/ui/src/styles/tokens.css, packages/ui/src/styles/theme.css
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, Input, Label, cn } from '@atlas/ui';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Callout, CodeBlock, LabeledSwitch } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

const WATCHED = [
  '--brand',
  '--primary',
  '--primary-soft',
  '--background',
  '--foreground',
  '--muted',
  '--radius-md',
] as const;
type Watched = (typeof WATCHED)[number];

function Demo() {
  const [dark, setDark] = useState(false);
  const [redeclare, setRedeclare] = useState(false);
  const [brand, setBrand] = useState('#4f46e5');
  const [radius, setRadius] = useState(8);
  const [resolved, setResolved] = useState<Partial<Record<Watched, string>>>({});
  const preview = useRef<HTMLDivElement>(null);
  const brandId = useId();
  const radiusId = useId();

  // Read the values AFTER the DOM has the new class and inline variables (an effect runs after commit).
  useEffect(() => {
    const node = preview.current;
    if (!node) return;
    const style = getComputedStyle(node);
    const next: Partial<Record<Watched, string>> = {};
    for (const name of WATCHED) next[name] = style.getPropertyValue(name).trim() || '(not set)';
    setResolved(next);
  }, [dark, brand, radius, redeclare]);

  // Inline custom properties: TypeScript's CSSProperties does not know "--brand", so we widen the type.
  // PITFALL: `:root { --primary: var(--brand) }` is resolved ON :root. Children inherit the finished
  // colour, not the formula, so a new --brand on this box alone does not change --primary here.
  // Re-declaring the role on the box makes it resolve against the box's own --brand.
  const localTokens = {
    '--brand': brand,
    '--radius-md': `${radius / 16}rem`,
    ...(redeclare ? { '--primary': 'var(--brand)', '--ring': 'var(--brand)' } : {}),
  } as CSSProperties;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <LabeledSwitch label="Dark theme (this box only)" checked={dark} onCheckedChange={setDark} />
        <LabeledSwitch
          label="Re-declare --primary on the box"
          checked={redeclare}
          onCheckedChange={setRedeclare}
          hint="Off: --primary keeps the value computed on :root."
        />
        <div className="grid gap-1">
          <Label htmlFor={brandId}>--brand</Label>
          <input
            id={brandId}
            type="color"
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
            className="h-9 w-16 cursor-pointer rounded-md border"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={radiusId}>--radius-md: {radius}px</Label>
          <Input
            id={radiusId}
            type="range"
            min={0}
            max={24}
            value={radius}
            onChange={(event) => setRadius(Number(event.target.value))}
            className="w-40"
          />
        </div>
      </div>

      <div
        ref={preview}
        style={localTokens}
        className={cn('grid gap-3 rounded-lg border bg-background p-4 text-foreground', dark && 'dark')}
        data-testid="token-preview"
      >
        <p className="text-sm">
          This box uses only token classes: <code>bg-background</code>, <code>text-foreground</code>,{' '}
          <code>bg-primary</code>, <code>rounded-md</code>.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button>Primary button</Button>
          <Button variant="secondary">Secondary</Button>
          <Badge tone="primary">Soft badge</Badge>
        </div>
        <div className="rounded-md bg-muted p-3 text-sm text-muted-foreground">A muted panel with rounded-md.</div>
      </div>

      <table className="w-full text-sm">
        <caption className="text-start font-medium">Resolved values inside the box (getComputedStyle)</caption>
        <thead>
          <tr className="border-b">
            <th scope="col" className="py-1 text-start">
              Token
            </th>
            <th scope="col" className="text-start">
              Value now
            </th>
          </tr>
        </thead>
        <tbody>
          {WATCHED.map((name) => (
            <tr key={name} className="border-b">
              <th scope="row" className="py-1 text-start font-mono font-normal">
                {name}
              </th>
              <td className="font-mono text-xs break-all">{resolved[name] ?? '…'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Callout tone="tip">
        Pick a brand colour with the switch off: <code>--brand</code> changes in the box, but <code>--primary</code>{' '}
        does not. A variable that uses <code>var()</code> is resolved on the element that declares it, here{' '}
        <code>:root</code>, and children inherit the finished colour. Turn the switch on and <code>--primary</code>{' '}
        follows, because the role is now declared on the box. This is why Atlas sets <code>--brand</code> on{' '}
        <code>&lt;html&gt;</code>. Turning on dark changes <code>--background</code> but not the brand.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A <strong>design token</strong> is a named design decision: a colour, a radius, a spacing step, a shadow, a
        duration. In Atlas tokens are <strong>CSS custom properties</strong> (CSS variables) on <code>:root</code>.
      </p>
      <h3>Three layers</h3>
      <ol>
        <li>
          <strong>Raw values</strong>: <code>--brand: #4f46e5</code>, plus shades made with <code>color-mix()</code>.
        </li>
        <li>
          <strong>Semantic roles</strong>: <code>--primary</code>, <code>--muted</code>, <code>--danger</code>. A
          component asks for a role, not a colour.
        </li>
        <li>
          <strong>Tailwind theme</strong>: <code>@theme inline</code> maps <code>--color-primary</code> to{' '}
          <code>var(--primary)</code>, which creates the classes <code>bg-primary</code>, <code>text-primary</code> and
          so on.
        </li>
      </ol>
      <CodeBlock
        title="tokens.css and theme.css (shortened)"
        language="ts"
        highlight={[3, 7, 11]}
        code={`:root {
  --brand: #4f46e5;
  --primary: var(--brand);          /* role points at a raw value */
  --background: #ffffff;
}
.dark {
  --background: #0b1120;            /* dark theme redefines roles only */
}
@theme inline {
  --color-background: var(--background);
  --color-primary: var(--primary);  /* -> bg-primary, text-primary, ... */
}`}
      />
      <h3>Why dark mode is just a class</h3>
      <p>
        The <code>.dark</code> rule redefines the role variables. Every element below it inherits the new values, so
        components do not need <code>dark:</code> classes for colours at all. The theme switch only toggles one class on{' '}
        <code>&lt;html&gt;</code>.
      </p>
      <Callout tone="pitfall">
        Tailwind v4 has <code>@theme</code> and <code>@theme inline</code>. Plain <code>@theme</code> resolves the
        variable once, at <code>:root</code>. Then a <code>.dark</code> override deeper in the tree has no effect.{' '}
        <code>inline</code> makes the utility use <code>var(--primary)</code> directly, so overrides work at run time.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'design-system/tokens',
  track: 'design-system',
  order: 1,
  title: 'Design tokens',
  summary:
    'Tokens are CSS variables with semantic names. Themes and brands redefine the variables; components never change.',
  sayIt:
    'We keep raw values, semantic roles and the Tailwind theme as three layers of CSS variables, so a theme is a variable change and not a rebuild.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/ui/src/styles/tokens.css', note: 'Raw values and semantic roles, light and dark.' },
    { path: 'packages/ui/src/styles/theme.css', note: '`@theme inline` maps the tokens to Tailwind utilities.' },
    {
      path: 'apps/portal/src/app/theme/ThemeSync.tsx',
      note: 'Toggles the `dark` class on <html> from the preferences.',
    },
  ],
  questions: [
    {
      q: 'What is a design token and why use semantic names?',
      a: 'A design token is a named design decision, like a colour, radius or spacing step, stored in one place. Semantic names describe the role ("primary", "danger", "muted") instead of the value ("indigo-600"). Components then ask for a role, so they do not care which colour it is today. A rebrand or a dark theme changes the role values only. Without semantic names you would search and replace colours in hundreds of files.',
      pocket: 'Tokens name decisions; semantic names let you change the value without touching components.',
    },
    {
      q: 'How does dark mode work in this design system?',
      a: 'The light values live on :root. A .dark rule redefines only the role variables such as --background and --foreground. Because CSS variables are inherited, everything inside the element with the dark class sees the new values. Components use the same classes in both themes, so there is no dark: prefix for colours. The app only toggles one class on the html element.',
      pocket: 'Dark mode is one class that redefines the role variables; inheritance does the rest.',
    },
    {
      q: 'Why CSS variables instead of a JavaScript theme object (like a CSS-in-JS ThemeProvider)?',
      a: 'CSS variables are resolved by the browser, so changing a theme does not re-render any React component. They work in plain CSS, in Tailwind classes, and in third-party widgets. They can be scoped to a subtree, which is useful for previews and white-label sections. A JavaScript theme object needs React context and re-renders consumers on change. The cost of variables is weaker type safety, which we cover by using only the generated Tailwind classes.',
      pocket: 'Variables change themes in the browser with zero React re-renders.',
    },
    {
      q: 'What is the difference between @theme and @theme inline in Tailwind v4?',
      a: 'Both create utility classes from theme variables. Plain @theme makes the utility read the theme variable defined at the root, so the value is effectively fixed there. @theme inline writes the referenced value, var(--primary), straight into the utility. That way an override of --primary on any element, like .dark or a brand box, changes the utility there. For runtime theming you want inline.',
      pocket: 'Use @theme inline so utilities follow variable overrides at run time.',
    },
  ],
});

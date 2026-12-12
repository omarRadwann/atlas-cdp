/**
 * WHAT   Lesson: runtime theming (white-label brand colour) and colour contrast checks.
 * WHY    A CDP is sold to many companies that want their own colour. Atlas sets one CSS variable
 *        at run time and derives the palette, and it must keep text readable (WCAG AA).
 * TOPIC  Design system: theming with CSS variables; `color-mix()`; WCAG contrast ratio.
 * HOW    The demo calls the REAL `applyBrandColor(color, element)` from @atlas/ui on a LOCAL preview
 *        element (never on <html>, so the app around the lesson keeps its brand). The preview
 *        re-declares the role variables, because `var()` in a custom property resolves where it is
 *        declared (on :root), not where it is used. It shows the
 *        contrast ratios computed by `contrastRatio` and AA pass/fail. The preview is a memoised
 *        component with a RenderCounter: changing the brand does not re-render it at all.
 * TRADE-OFF  Derived shades (color-mix) are approximate; a designer-made palette per brand looks
 *        better but needs a build step per customer.
 * SAY IT "A brand is one CSS variable set at run time; we compute the foreground for contrast, and no component re-renders."
 * SEE    packages/ui/src/theme/brand.ts, packages/ui/src/styles/tokens.css
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, Input, Label, applyBrandColor, contrastRatio, isHexColor, readableForeground } from '@atlas/ui';
import { memo, useEffect, useId, useRef, useState, type Ref } from 'react';
import { Callout, CodeBlock, RenderCounter } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

// Invented customer brands for the demo.
const PRESETS = [
  { name: 'Dune Retail', color: '#4f46e5' },
  { name: 'Palm Grocers', color: '#0f766e' },
  { name: 'Saffron Air', color: '#f59e0b' },
  { name: 'Coral Bank', color: '#fb7185' },
  { name: 'Night Souq', color: '#111827' },
] as const;

/**
 * PITFALL: tokens.css declares the roles (`--primary: var(--brand)`, the `--brand-50` shades...) on
 * :root, and a `var()` inside a custom property is resolved on the element that declares it.
 * Children inherit the finished colour, so a new `--brand` on this box alone would change nothing.
 * A scoped theme must re-declare the roles on the scope element. These arbitrary-property classes
 * copy the formulas from tokens.css (light, plus the two shades that differ in dark mode).
 * On <html>, which is what the app does, no re-declaring is needed.
 */
const SCOPED_ROLES = [
  '[--primary:var(--brand)] [--primary-foreground:var(--brand-foreground)] [--ring:var(--brand)]',
  '[--brand-50:color-mix(in_oklch,var(--brand)_8%,white)] [--brand-100:color-mix(in_oklch,var(--brand)_16%,white)]',
  '[--brand-200:color-mix(in_oklch,var(--brand)_32%,white)] [--brand-700:color-mix(in_oklch,var(--brand)_80%,black)]',
  '[--brand-900:color-mix(in_oklch,var(--brand)_50%,black)]',
  'dark:[--brand-50:color-mix(in_oklch,var(--brand)_18%,#0b1120)] dark:[--brand-900:color-mix(in_oklch,var(--brand)_30%,white)]',
  '[--primary-soft:var(--brand-50)] [--primary-soft-foreground:var(--brand-900)]',
].join(' ');

/**
 * The themed preview. Memoised and prop-stable: it never re-renders when the brand changes,
 * because the brand reaches it through a CSS variable, not through React.
 */
const BrandPreview = memo(function BrandPreview({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      className={`grid gap-3 rounded-lg border bg-background p-4 text-foreground ${SCOPED_ROLES}`}
      data-testid="brand-preview"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button>Primary action</Button>
        <Button variant="outline">Outline</Button>
        <Badge tone="primary">Soft badge</Badge>
        <RenderCounter label="Preview" />
      </div>
      <p className="text-sm">
        Link colour uses <span className="font-medium text-primary underline">text-primary</span> on the background.
      </p>
      <div className="flex gap-1" aria-hidden>
        {['bg-brand-50', 'bg-brand-100', 'bg-brand-200', 'bg-primary', 'bg-brand-700', 'bg-brand-900'].map((c) => (
          <span key={c} className={`h-6 w-10 rounded-sm border ${c}`} />
        ))}
      </div>
    </div>
  );
});

function Verdict({ label, ratio, min }: { label: string; ratio: number; min: number }) {
  const pass = ratio >= min;
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <span>{label}:</span>
      <strong className="tabular-nums">{ratio.toFixed(2)}:1</strong>
      <Badge tone={pass ? 'success' : 'danger'}>
        {pass ? 'Pass' : 'Fail'} AA (needs {min}:1)
      </Badge>
    </li>
  );
}

function Demo() {
  const [color, setColor] = useState<string>(PRESETS[1].color);
  const [text, setText] = useState<string>(PRESETS[1].color);
  const preview = useRef<HTMLDivElement>(null);
  const pickerId = useId();
  const hexId = useId();
  const hexHintId = useId();

  // Sync React state to the DOM: an effect is the right tool for writing to an external system.
  useEffect(() => {
    if (preview.current) applyBrandColor(color, preview.current);
  }, [color]);

  const foreground = readableForeground(color);

  function choose(next: string) {
    setText(next);
    if (isHexColor(next)) setColor(next.toLowerCase());
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Example brands (invented)">
        {PRESETS.map((preset) => (
          <Button
            key={preset.name}
            size="sm"
            variant={color === preset.color ? 'primary' : 'outline'}
            aria-pressed={color === preset.color}
            onClick={() => choose(preset.color)}
          >
            <span className="size-3 rounded-full border" style={{ backgroundColor: preset.color }} aria-hidden />
            {preset.name}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="grid gap-1">
          <Label htmlFor={pickerId}>Brand colour</Label>
          <input
            id={pickerId}
            type="color"
            value={color}
            onChange={(e) => choose(e.target.value)}
            className="h-9 w-16 cursor-pointer rounded-md border"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={hexId}>Hex</Label>
          <Input
            id={hexId}
            value={text}
            onChange={(e) => choose(e.target.value)}
            aria-invalid={isHexColor(text) ? undefined : true}
            aria-describedby={hexHintId}
            className="w-32 font-mono"
          />
          <span id={hexHintId} className="text-xs text-muted-foreground">
            {isHexColor(text) ? 'Format #rrggbb' : 'Not a #rrggbb colour: ignored, like applyBrandColor does.'}
          </span>
        </div>
      </div>

      <BrandPreview ref={preview} />

      <ul className="grid gap-1">
        <li className="text-sm">
          Foreground chosen by <code>readableForeground</code>: <code>{foreground}</code>
        </li>
        <Verdict label="Button text on brand" ratio={contrastRatio(color, foreground)} min={4.5} />
        <Verdict label="White text on brand" ratio={contrastRatio(color, '#ffffff')} min={4.5} />
        <Verdict label="Brand as link text on white" ratio={contrastRatio(color, '#ffffff')} min={4.5} />
        <Verdict
          label="Brand as a UI shape (border, focus ring) on white"
          ratio={contrastRatio(color, '#ffffff')}
          min={3}
        />
      </ul>
      <Callout tone="tip">
        Try <strong>Saffron Air</strong>: the button text switches to dark because white would fail. But the same yellow
        used as link text on white fails too. Contrast is checked per pair of colours, not per colour.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A <strong>theme</strong> is a set of token values. Atlas has two kinds: light/dark (a class on{' '}
        <code>&lt;html&gt;</code>) and a <strong>brand colour</strong> chosen at run time (white-label). Both change CSS
        variables only, so React does not re-render anything to apply them.
      </p>
      <CodeBlock
        title="packages/ui/src/theme/brand.ts (shortened)"
        highlight={[3, 4]}
        code={`export function applyBrandColor(color: string, element = document.documentElement) {
  if (!isHexColor(color)) return;                                   // never trust input
  element.style.setProperty('--brand', color);
  element.style.setProperty('--brand-foreground', readableForeground(color));
}`}
      />
      <p>
        The CSS derives the rest: <code>--brand-50: color-mix(in oklch, var(--brand) 8%, white)</code> and so on. One
        variable in, a full palette out.
      </p>
      <h3>Contrast</h3>
      <p>
        WCAG AA asks for a contrast ratio of at least <strong>4.5:1</strong> for normal text and <strong>3:1</strong>{' '}
        for large text and UI shapes. The ratio comes from the <em>relative luminance</em> of the two colours:{' '}
        <code>(L1 + 0.05) / (L2 + 0.05)</code>. Customers pick any colour, so the code picks black or white text for the
        brand background: white or a near-black slate (<code>#0f172a</code>), whichever has more contrast.
      </p>
      <Callout tone="pitfall">
        A customer colour can still fail where it is used as <em>text</em> (links, <code>text-primary</code>). A
        complete solution also derives a darker &ldquo;brand text&rdquo; shade, or warns the admin who picks the colour.
      </Callout>
      <h3>Scoped themes</h3>
      <p>
        <code>applyBrandColor(color, element)</code> can set <code>--brand</code> on any element, and variables
        inherit. But there is a catch: <code>--primary: var(--brand)</code> is declared on <code>:root</code>, and a{' '}
        <code>var()</code> inside a custom property is resolved on the element that declares it. Children inherit the
        finished colour, not the formula. So a scoped theme must also re-declare the roles on the scope element. The
        demo&apos;s preview does that with a few arbitrary-property classes, which lets it show a brand without
        changing the app around it. The app itself sets <code>--brand</code> on <code>&lt;html&gt;</code>, where the
        roles live, so it needs no extra step.
      </p>
    </>
  );
}

export default defineLesson({
  id: 'design-system/theming',
  track: 'design-system',
  order: 5,
  title: 'Theming and brand colour',
  summary:
    'Set one CSS variable at run time to rebrand the app, derive the shades in CSS, and pick a readable foreground by measuring contrast.',
  sayIt:
    'White-labelling is one CSS variable set at run time; the palette is derived with color-mix, the text colour is chosen by contrast ratio, and no React component re-renders.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/ui/src/theme/brand.ts', note: '`applyBrandColor`, `contrastRatio`, `readableForeground`.' },
    { path: 'packages/ui/src/styles/tokens.css', note: 'Brand shades derived with color-mix().' },
    { path: 'apps/portal/src/app/theme/ThemeSync.tsx', note: 'Applies the saved brand colour to <html>.' },
  ],
  questions: [
    {
      q: 'How would you implement white-label theming in a React app?',
      a: 'Define components against semantic tokens stored as CSS variables. At run time, set the brand variable on the root element from the customer settings. Derive lighter and darker shades in CSS with color-mix, so one value creates the palette. Pick the text colour on brand backgrounds by contrast, and validate the input colour. Because only CSS variables change, no component re-renders and no rebuild is needed.',
      pocket: 'Set one CSS variable at run time, derive shades in CSS, check contrast.',
    },
    {
      q: 'What is the WCAG contrast requirement and how is it calculated?',
      a: 'WCAG 2.1 AA requires 4.5:1 for normal text and 3:1 for large text and for non-text UI parts like borders and focus rings. The ratio is (L1 + 0.05) / (L2 + 0.05), where L1 is the relative luminance of the lighter colour and L2 of the darker one. Relative luminance converts sRGB channels to linear light and weights green most. The result goes from 1:1 to 21:1. It is always about a pair of colours.',
      pocket: '4.5:1 for text, 3:1 for large text and UI shapes, from relative luminance.',
    },
    {
      q: 'Why does changing the theme through CSS variables not re-render React components?',
      a: 'The components render the same class names, like bg-primary, in every theme. Only the value behind the variable changes, and that is resolved by the browser during style calculation. React state does not change, so React has nothing to render. Compare this with a theme object in React context, where every consumer re-renders on change. In the demo the preview’s render counter stays the same while the brand changes.',
      pocket: 'The classes stay the same; the browser resolves new variable values without React.',
    },
  ],
});

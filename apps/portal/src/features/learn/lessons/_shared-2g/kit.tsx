/**
 * WHAT   Small building blocks for the 2G lessons: prose, code, before/after, demo frame,
 *        render counter, stat and log views.
 * WHY    Every lesson needs the same pieces. Stage 2F built the shared lesson framework at the
 *        same time; `CodeBlock` here now delegates to 2F's highlighted CodeBlock. The rest are
 *        2G copies until Stage 3 merges them. The "say it" line is the lesson's `sayIt` field,
 *        which the 2F lesson page shows.
 * TOPIC  Composition: small presentational components with clear props.
 * HOW    Pure view components with token classes (`bg-surface`, `border`) and logical
 *        properties (`ps-`, `text-start`) so they work in light/dark and in RTL.
 *        `RenderCounter` counts commits in an effect and writes to the DOM through a ref,
 *        so counting does not cause another render.
 * TRADE-OFF  Duplicates what 2F builds (CodeBlock, Compare, RenderCounter). We accept the copy
 *        to keep parallel work unblocked; it is listed under "promote to shared".
 * SAY IT "Keep presentational pieces small and dumb; the lesson composes them."
 * SEE    apps/portal/src/features/learn/types.ts, learn/patterns/compound-components
 */
import { cn } from '@atlas/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { CodeBlock as HighlightedCode } from '../../components/index.ts';

/**
 * Text wrapper with readable spacing for headings, paragraphs and lists.
 * @example <Prose><p>Text</p></Prose>
 */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="grid max-w-3xl gap-3 text-sm leading-6 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h3]:mt-2 [&_h3]:text-base [&_h3]:font-semibold [&_li]:ms-5 [&_ol]:list-decimal [&_ul]:list-disc">
      {children}
    </div>
  );
}

/**
 * A code sample, highlighted by 2F's CodeBlock (always left-to-right, even in Arabic).
 * @example <CodeBlock label="store.ts" code={`const x = 1;`} />
 * WHY a thin wrapper: 2G lessons keep their `label` prop while the look comes from the shared component.
 */
export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return <HighlightedCode code={code.trim()} {...(label === undefined ? {} : { title: label })} />;
}

/**
 * Before and after code side by side (stacked on small screens).
 * @example <Compare before={oldCode} after={newCode} beforeNote="Mixed jobs" afterNote="One job each" />
 */
export function Compare({
  before,
  after,
  beforeNote,
  afterNote,
}: {
  before: string;
  after: string;
  beforeNote: string;
  afterNote: string;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <section aria-label="Before" className="grid content-start gap-1">
        <h4 className="text-sm font-semibold text-danger">Before</h4>
        <p className="text-xs text-muted-foreground">{beforeNote}</p>
        <CodeBlock code={before} />
      </section>
      <section aria-label="After" className="grid content-start gap-1">
        <h4 className="text-sm font-semibold text-success">After</h4>
        <p className="text-xs text-muted-foreground">{afterNote}</p>
        <CodeBlock code={after} />
      </section>
    </div>
  );
}

/**
 * A frame around a live demo: title, a hint of what to try, and the content.
 * @example <DemoFrame title="Selectors" hint="Click +1 and watch the counters">...</DemoFrame>
 */
export function DemoFrame({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-3 rounded-lg border bg-surface p-4 text-surface-foreground">
      <div className="grid gap-1">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}

/**
 * Shows how many times this spot has been committed to the screen.
 * Put it inside a component: it re-renders whenever that component re-renders.
 * @example <RenderCounter label="List renders" />
 * WHY effect + ref: changing state here would cause another render and count itself forever.
 *     Writing to the DOM node directly is safe and invisible to React.
 * PITFALL: in development Strict Mode, React mounts twice, so the first value can be 2.
 */
export function RenderCounter({ label = 'Renders', className }: { label?: string; className?: string }) {
  const count = useRef(0);
  const output = useRef<HTMLOutputElement>(null);
  // No dependency array on purpose: run after every commit of the parent.
  useEffect(() => {
    count.current += 1;
    if (output.current) output.current.textContent = String(count.current);
  });
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border bg-background px-2 py-0.5 font-mono text-xs',
        className,
      )}
    >
      {label}: <output ref={output}>0</output>
    </span>
  );
}

/**
 * A small labelled number.
 * @example <Stat label="Requests" value={3} />
 */
export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'good' | 'bad' | undefined }) {
  return (
    <div className="grid min-w-24 gap-0.5 rounded-md border bg-background px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          'font-mono text-lg font-semibold',
          tone === 'good' && 'text-success',
          tone === 'bad' && 'text-danger',
        )}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * A scrolling log of lines, newest last, announced politely to screen readers.
 * @example <LogView label="Events" lines={['connected', 'message 1']} />
 */
export function LogView({
  label,
  lines,
  empty = 'Nothing yet.',
}: {
  label: string;
  lines: readonly string[];
  empty?: string;
}) {
  return (
    <div className="grid gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <ol
        aria-label={label}
        aria-live="polite"
        dir="ltr"
        className="max-h-48 overflow-y-auto rounded-md border bg-muted p-2 text-start font-mono text-xs leading-5"
      >
        {lines.length === 0 ? <li className="list-none text-muted-foreground">{empty}</li> : null}
        {lines.map((line, i) => (
          // Index keys are fine: the log only appends and never reorders.
          <li key={i} className="list-none">
            {line}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * A row of controls that wraps on small screens.
 * @example <Toolbar><Button>Run</Button></Toolbar>
 */
export function Toolbar({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      {children}
    </div>
  );
}

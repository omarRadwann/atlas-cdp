/**
 * WHAT   Small layout pieces for lessons: `Prose` (readable text), `Stat` (a labelled number),
 *        `LogView` (a scrolling log) and `Toolbar` (a row of controls).
 * WHY    Many lessons show the same kinds of things. Shared pieces keep every lesson looking the
 *        same and keep lesson files about the topic, not about layout.
 * TOPIC  Composition: small presentational components with clear props; logical properties for RTL.
 * HOW    Pure view components with token classes (`bg-surface`, `border`) and logical
 *        properties (`ps-`, `text-start`), so they work in light and dark and in RTL.
 * TRADE-OFF  They live in the Learn feature, not in packages/ui: only lessons need them.
 * SAY IT "Keep presentational pieces small and dumb; the lesson composes them."
 * SEE    apps/portal/src/features/learn/components/index.ts
 */
import { cn } from '@atlas/ui';
import type { ReactNode } from 'react';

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

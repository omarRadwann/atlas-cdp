/**
 * WHAT   Layout helpers for lessons: `DemoFrame` (a bordered box around a live demo with a
 *        "what to try" line), `Callout` (a tinted note) and `LabeledSwitch` (a switch with a label).
 * WHY    Every lesson has the same pieces. Shared helpers keep 40 lessons looking the same and
 *        keep each lesson file about the topic, not about layout.
 * TOPIC  Composition; accessible form controls (a label tied to a switch by id).
 * HOW    Plain components with `children`. `LabeledSwitch` uses `useId` so the label and the
 *        switch are linked even when the same demo appears twice on a page.
 * TRADE-OFF  A few small helpers in the Learn feature instead of in packages/ui: they are only
 *        useful for lessons.
 * SAY IT "useId makes label-to-input links safe when a component renders more than once."
 * SEE    apps/portal/src/features/learn/components/index.ts
 */
import { Card, CardContent, Label, Switch, cn } from '@atlas/ui';
import { FlaskConical, Info, Lightbulb, TriangleAlert } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface DemoFrameProps {
  /** Name of the demo. Default: the generic "Try it". */
  title?: string;
  /** What the reader should try, e.g. "Type in the box and watch which counters move." */
  instructions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Frames a live demo.
 * @example
 * <DemoFrame instructions="Click +1 and watch the counters.">
 *   <Counter />
 * </DemoFrame>
 */
export function DemoFrame({ title, instructions, children, className }: DemoFrameProps) {
  const { t } = useTranslation('learn');
  const frame = (
    <Card className={cn('border-primary/40', className)}>
      <CardContent className="grid gap-3 pt-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <FlaskConical className="size-4" aria-hidden />
          {title ?? t('components.demo.title')}
        </p>
        {instructions ? <p className="text-sm text-muted-foreground">{instructions}</p> : null}
        <div className="grid gap-3">{children}</div>
      </CardContent>
    </Card>
  );
  // WHY a named region only with a title: two unnamed 'Try it' regions on a page would be ambiguous.
  return title ? <section aria-label={title}>{frame}</section> : frame;
}

const CALLOUT = {
  info: { icon: Info, className: 'bg-primary-soft text-primary-soft-foreground' },
  tip: { icon: Lightbulb, className: 'bg-success-soft text-foreground' },
  pitfall: { icon: TriangleAlert, className: 'bg-warning-soft text-foreground' },
} as const;

export interface CalloutProps {
  tone?: keyof typeof CALLOUT;
  children: ReactNode;
}

/**
 * A short highlighted note inside an explanation.
 * @example <Callout tone="pitfall">An empty dependency array is not "run once" in Strict Mode.</Callout>
 */
export function Callout({ tone = 'info', children }: CalloutProps) {
  const { icon: Icon, className } = CALLOUT[tone];
  return (
    <div className={cn('flex gap-2 rounded-md p-3 text-sm leading-6', className)}>
      <Icon className="mt-1 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export interface LabeledSwitchProps {
  label: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Extra line under the label. */
  hint?: ReactNode;
}

/**
 * A switch with a clickable label.
 * @example <LabeledSwitch label="Use memo" checked={on} onCheckedChange={setOn} />
 */
export function LabeledSwitch({ label, checked, onCheckedChange, hint }: LabeledSwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} className="mt-0.5" />
      <div className="grid gap-0.5">
        <Label htmlFor={id}>{label}</Label>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
    </div>
  );
}

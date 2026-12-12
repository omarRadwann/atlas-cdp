/**
 * WHAT   A before/after panel: two columns on wide screens, a toggle on narrow ones.
 * WHY    Many lessons are "here is the problem, here is the fix". Seeing both at once is the
 *        fastest way to learn the difference.
 * TOPIC  Composition with `ReactNode` slots; responsive layout with logical properties.
 * HOW    `before` and `after` are any React nodes (a CodeBlock, a live demo, text). On small
 *        screens a two-button toggle (aria-pressed) chooses which side is shown; from the `md`
 *        breakpoint both sides are always visible.
 * TRADE-OFF  Slots (`before`, `after`) instead of compound components (<Compare.Before>):
 *        simpler to use, less flexible in layout.
 * SAY IT "Slots as props keep a layout component simple and fully typed."
 * SEE    learn/solid/* lessons (2G) use it for "before" and "after" code from this repo.
 */
import { Badge, Button, cn } from '@atlas/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface CompareProps {
  before: ReactNode;
  after: ReactNode;
  /** Default: "Before". */
  beforeLabel?: string;
  /** Default: "After". */
  afterLabel?: string;
  /** One line under both sides: what changed and why it is better. */
  note?: ReactNode;
  className?: string;
}

/**
 * Shows a "before" and an "after" side by side.
 * @example
 * <Compare
 *   before={<CodeBlock code={beforeCode} />}
 *   after={<CodeBlock code={afterCode} />}
 *   note="The node types object moved outside the component, so nodes stop remounting."
 * />
 */
export function Compare({ before, after, beforeLabel, afterLabel, note, className }: CompareProps) {
  const { t } = useTranslation('learn');
  const [side, setSide] = useState<'before' | 'after'>('before');
  const labels = {
    before: beforeLabel ?? t('components.compare.before'),
    after: afterLabel ?? t('components.compare.after'),
  };

  return (
    <section className={cn('grid gap-3', className)} aria-label={t('components.compare.label')}>
      {/* The toggle only exists below the md breakpoint, where there is room for one side. */}
      <div className="flex gap-2 md:hidden" role="group" aria-label={t('components.compare.choose')}>
        {(['before', 'after'] as const).map((key) => (
          <Button
            key={key}
            size="sm"
            variant={side === key ? 'primary' : 'outline'}
            aria-pressed={side === key}
            onClick={() => setSide(key)}
          >
            {labels[key]}
          </Button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className={cn('grid min-w-0 content-start gap-2', side !== 'before' && 'max-md:hidden')}>
          <Badge tone="danger" className="justify-self-start">
            {labels.before}
          </Badge>
          {before}
        </div>
        <div className={cn('grid min-w-0 content-start gap-2', side !== 'after' && 'max-md:hidden')}>
          <Badge tone="success" className="justify-self-start">
            {labels.after}
          </Badge>
          {after}
        </div>
      </div>
      {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
    </section>
  );
}

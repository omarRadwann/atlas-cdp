/**
 * WHAT   A small badge that shows how many times the component around it has rendered and
 *        committed, and flashes each time.
 * WHY    Most React performance lessons are about "this re-rendered, that did not". A counter
 *        you can see makes re-renders visible without opening the Profiler.
 * TOPIC  React internals: render vs commit; refs; layout effects.
 * HOW    A ref holds the count. A layout effect with no dependency array runs after EVERY
 *        commit of this component, adds one, and writes the number straight into the DOM node.
 *        Writing to the DOM (not to state) means the counter itself never causes a render.
 * TRADE-OFF  It counts commits, not render calls. A render that React throws away (Strict Mode
 *        double render, an interrupted transition) is not counted. That is what users see, and
 *        it is honest; the render-vs-commit lesson shows the other number on purpose.
 * SAY IT "Count commits with a layout effect and a ref, so measuring does not cause renders."
 * SEE    learn/react-internals/render-vs-commit, learn/react-internals/memo-and-friends
 */
import { cn } from '@atlas/ui';
import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Briefly highlights a node with the Web Animations API (no CSS file, no state).
 * WHY the guards: jsdom (tests) has no `animate`, and users who ask for reduced motion get none.
 */
function flash(node: HTMLElement): void {
  // WHY a cast to unknown: the DOM types say `animate` always exists; in jsdom it does not.
  if (typeof (node as unknown as { animate?: unknown }).animate !== 'function') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  node.animate(
    [
      { backgroundColor: 'var(--color-warning-soft)', boxShadow: '0 0 0 2px var(--color-warning)' },
      { backgroundColor: 'transparent', boxShadow: '0 0 0 2px transparent' },
    ],
    { duration: 600, easing: 'ease-out' },
  );
}

export interface RenderCounterProps {
  /** Name shown before the number, e.g. "Child". Default: "Renders". */
  label?: string;
  className?: string;
}

/**
 * Put it inside any component to see how often that component commits.
 * @example
 * function Row({ name }: { name: string }) {
 *   return <li>{name} <RenderCounter label="Row" /></li>;
 * }
 * WHY the counter must be rendered BY the component you measure: it re-renders when its parent
 * re-renders. If the parent is skipped (memo), the counter is skipped too, which is the point.
 */
export function RenderCounter({ label, className }: RenderCounterProps) {
  const { t } = useTranslation('learn');
  const count = useRef(0);
  const output = useRef<HTMLSpanElement>(null);

  // No dependency array on purpose: run after every commit of this component.
  useLayoutEffect(() => {
    count.current += 1;
    const node = output.current;
    if (!node) return;
    node.textContent = String(count.current);
    flash(node);
  });

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border bg-surface px-2 py-0.5 font-mono text-xs text-foreground',
        className,
      )}
      data-testid="render-counter"
    >
      <span className="text-muted-foreground">{label ?? t('components.renderCounter.label')}</span>
      <span
        ref={output}
        // PITFALL: no aria-live here. A live region that changes on every render floods screen readers.
        className="min-w-4 rounded-sm px-0.5 text-center font-semibold"
      >
        0
      </span>
    </span>
  );
}

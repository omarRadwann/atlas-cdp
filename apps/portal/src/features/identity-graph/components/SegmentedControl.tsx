/**
 * WHAT   `SegmentedControl`: a small group of toggle buttons where exactly one is on
 *        (used for "React Flow | Canvas" and the layout picker).
 * WHY    A Select hides the options; for two or three choices the reader should see them all
 *        and switch with one click.
 * TOPIC  Typing a generic component (`<V extends string>`); accessible toggle buttons
 *        (`aria-pressed`) inside a labelled `role="group"`.
 * HOW    The value type V is inferred from `options`, so `onChange` receives the exact union
 *        ('react-flow' | 'canvas'), never a plain string.
 * TRADE-OFF  Toggle buttons are simpler than a radio group with arrow-key movement; each
 *        button is a tab stop, which is fine for two or three options.
 * SAY IT "A generic component keeps the caller's union type all the way to the callback."
 * SEE    learn/typescript/generic-components (promote to packages/ui later)
 */
import { cn } from '@atlas/ui';

export interface SegmentedOption<V extends string> {
  readonly value: V;
  readonly label: string;
  readonly disabled?: boolean;
}

/**
 * One-of-N toggle buttons.
 * @example
 * <SegmentedControl label="Renderer" value={id} onChange={setId}
 *   options={[{ value: 'react-flow', label: 'React Flow' }, { value: 'canvas', label: 'Canvas' }]} />
 */
export function SegmentedControl<V extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: V;
  options: readonly SegmentedOption<V>[];
  onChange: (value: V) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex rounded-md border bg-muted p-0.5', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={option.disabled}
          onClick={() => {
            onChange(option.value);
          }}
          className={cn(
            'rounded-sm px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50',
            option.value === value && 'bg-surface text-foreground shadow-sm',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

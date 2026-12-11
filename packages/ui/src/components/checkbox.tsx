/**
 * WHAT   `Checkbox`: an accessible checkbox on Radix, with an indeterminate state.
 * WHY    "Select all" needs a third state (some selected). Native checkboxes support it only
 *        through a DOM property, not an attribute.
 * TOPIC  Radix primitives; tri-state controls.
 * HOW    Radix renders a `button role="checkbox"` with `aria-checked="mixed"` for indeterminate.
 * SEE    packages/ui/src/data-table/data-table.tsx
 * TRADE-OFF  A button with role="checkbox" needs Radix to keep form behaviour; a native input is simpler but harder to style.
 * SAY IT "Indeterminate is a third state, shown to assistive tech as aria-checked="mixed"."
 */
import { Check, Minus } from 'lucide-react';
import { Checkbox as RadixCheckbox } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * A checkbox. Use `checked="indeterminate"` for a mixed state.
 * @example
 * <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} aria-label="Agree" />
 */
export function Checkbox({ className, ...props }: ComponentProps<typeof RadixCheckbox.Root>) {
  return (
    <RadixCheckbox.Root
      className={cn(
        'peer grid size-4 shrink-0 place-content-center rounded-sm border border-input shadow-sm disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground',
        className,
      )}
      {...props}
    >
      <RadixCheckbox.Indicator className="[&_svg]:size-3.5">
        {props.checked === 'indeterminate' ? <Minus aria-hidden /> : <Check aria-hidden />}
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  );
}

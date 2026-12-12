/**
 * WHAT   `RadioGroup` and `RadioGroupItem` on Radix.
 * WHY    Choose one of a few options with full keyboard support (arrow keys move the choice).
 * TOPIC  Radix primitives; roving tab index.
 * HOW    Only the selected radio is in the tab order; arrows move between items (roving
 *        tabindex). Radix reads the direction provider, so arrows follow RTL.
 * SEE    learn/design-system/radix-and-accessibility
 * TRADE-OFF  Custom radios need Radix to keep native keyboard behaviour; native inputs are lighter.
 * SAY IT "In a radio group, Tab enters the group and arrow keys move the choice."
 */
import { RadioGroup as RadixRadioGroup } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * A group of radio buttons.
 * @example
 * <RadioGroup value={role} onValueChange={setRole} aria-label="Role">
 *   <RadioGroupItem value="admin" id="r-admin" /> <Label htmlFor="r-admin">Admin</Label>
 * </RadioGroup>
 */
export function RadioGroup({ className, ...props }: ComponentProps<typeof RadixRadioGroup.Root>) {
  return <RadixRadioGroup.Root className={cn('grid gap-2', className)} {...props} />;
}

/** One option in a RadioGroup. @example <RadioGroupItem value="a" aria-label="A" /> */
export function RadioGroupItem({ className, ...props }: ComponentProps<typeof RadixRadioGroup.Item>) {
  return (
    <RadixRadioGroup.Item
      className={cn(
        'grid size-4 place-content-center rounded-full border border-input shadow-sm disabled:opacity-50 data-[state=checked]:border-primary',
        className,
      )}
      {...props}
    >
      <RadixRadioGroup.Indicator className="block size-2 rounded-full bg-primary" />
    </RadixRadioGroup.Item>
  );
}

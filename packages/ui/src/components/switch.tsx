/**
 * WHAT   `Switch`: an on/off toggle on Radix.
 * WHY    Settings that apply immediately (like consent) read better as a switch than a checkbox.
 * TOPIC  Radix primitives; RTL-aware motion.
 * HOW    Radix renders `role="switch"` with `aria-checked`. The thumb moves with a logical
 *        translate that flips in right-to-left layouts.
 * SEE    learn/design-system/rtl
 * TRADE-OFF  Switches imply an immediate effect; for values saved with a form, use a checkbox.
 * SAY IT "Use logical transforms so toggles slide the right way in RTL."
 */
import { Switch as RadixSwitch } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * A toggle switch.
 * @example
 * <Switch checked={on} onCheckedChange={setOn} aria-label="Email consent" />
 */
export function Switch({ className, ...props }: ComponentProps<typeof RadixSwitch.Root>) {
  return (
    <RadixSwitch.Root
      className={cn(
        'inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent bg-input transition-colors disabled:opacity-50 data-[state=checked]:bg-primary',
        className,
      )}
      {...props}
    >
      <RadixSwitch.Thumb className="block size-4 rounded-full bg-background shadow-sm transition-transform duration-(--duration-fast) data-[state=checked]:translate-x-4 rtl:data-[state=checked]:-translate-x-4" />
    </RadixSwitch.Root>
  );
}

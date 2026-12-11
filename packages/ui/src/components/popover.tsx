/**
 * WHAT   `Popover`: floating content anchored to a trigger (Radix Popover).
 * WHY    Filters, pickers and small forms open next to the button that opened them.
 * TOPIC  Radix primitives; compound components; portals and focus management.
 * HOW    Re-exports Radix Root/Trigger/Anchor/Close and a styled `PopoverContent` rendered in
 *        a portal. Focus moves into the popover and returns to the trigger on close.
 * SEE    packages/ui/src/components/combobox.tsx
 * TRADE-OFF  Portals escape overflow clipping but render outside the parent DOM, so CSS inheritance breaks.
 * SAY IT "Render floating content in a portal, and manage focus on open and close."
 */
import { Popover as RadixPopover } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const Popover = RadixPopover.Root;
export const PopoverTrigger = RadixPopover.Trigger;
export const PopoverAnchor = RadixPopover.Anchor;
export const PopoverClose = RadixPopover.Close;

/**
 * The floating panel of a popover.
 * @example
 * <Popover><PopoverTrigger asChild><Button>Filter</Button></PopoverTrigger>
 *   <PopoverContent>...</PopoverContent></Popover>
 */
export function PopoverContent({
  className,
  sideOffset = 4,
  align = 'start',
  ...props
}: ComponentProps<typeof RadixPopover.Content>) {
  return (
    <RadixPopover.Portal>
      <RadixPopover.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(
          'z-(--z-dropdown) w-72 rounded-md border bg-surface p-4 text-surface-foreground shadow-md outline-none',
          className,
        )}
        {...props}
      />
    </RadixPopover.Portal>
  );
}

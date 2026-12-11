/**
 * WHAT   `ScrollArea`: a scroll container with thin, styled scrollbars (Radix ScrollArea).
 * TOPIC  Radix primitives; RTL scrolling.
 * HOW    Native scrolling is kept (keyboard and touch work); only the scrollbar is custom.
 *        Radix reads the direction provider, so the bar sits on the left in Arabic.
 * WHY    Thin, themed scrollbars look better in dense panels, while keeping native scrolling.
 * SEE    packages/ui/src/data-table/data-table.tsx
 * TRADE-OFF  Custom scrollbars add DOM and JS; native scrollbars are always the most robust option.
 * SAY IT "Style the scrollbar, never replace the scrolling itself."
 */
import { ScrollArea as RadixScrollArea } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/** A styled scroll container. @example <ScrollArea className="h-64">...</ScrollArea> */
export function ScrollArea({ className, children, ...props }: ComponentProps<typeof RadixScrollArea.Root>) {
  return (
    <RadixScrollArea.Root className={cn('relative overflow-hidden', className)} {...props}>
      {/* WHY tabIndex: a scrollable region must be reachable by keyboard (axe: scrollable-region-focusable). */}
      <RadixScrollArea.Viewport className="size-full rounded-[inherit]" tabIndex={0}>
        {children}
      </RadixScrollArea.Viewport>
      <RadixScrollArea.Scrollbar orientation="vertical" className="flex w-2 touch-none select-none p-px">
        <RadixScrollArea.Thumb className="relative flex-1 rounded-full bg-border" />
      </RadixScrollArea.Scrollbar>
      <RadixScrollArea.Corner />
    </RadixScrollArea.Root>
  );
}

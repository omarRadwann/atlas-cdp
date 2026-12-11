/**
 * WHAT   `Separator`: a horizontal or vertical line.
 * TOPIC  Radix primitives; decorative vs semantic separators.
 * HOW    `decorative` (default) hides it from screen readers; set false when it separates content groups.
 * WHY    Visual dividers should not be read by screen readers unless they mean something.
 * SEE    packages/ui/src/components/dropdown-menu.tsx
 * TRADE-OFF  A styled <hr> would also work; Radix adds the decorative switch.
 * SAY IT "Decorative elements are hidden from assistive technology."
 */
import { Separator as RadixSeparator } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/** A dividing line. @example <Separator orientation="vertical" className="h-6" /> */
export function Separator({
  className,
  orientation = 'horizontal',
  decorative = true,
  ...props
}: ComponentProps<typeof RadixSeparator.Root>) {
  return (
    <RadixSeparator.Root
      orientation={orientation}
      decorative={decorative}
      className={cn('shrink-0 bg-border', orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px', className)}
      {...props}
    />
  );
}

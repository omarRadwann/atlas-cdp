/**
 * WHAT   `Tooltip`: a short hint on hover and keyboard focus (Radix Tooltip).
 * WHY    Hover-only hints exclude keyboard and touch users; Radix shows them on focus too.
 * TOPIC  Radix primitives; accessible descriptions.
 * HOW    `TooltipProvider` (once, near the root) shares the open delay. The simple
 *        `<Tooltip content="...">` wrapper covers the common case.
 *        PITFALL: never put essential information only in a tooltip; touch users may not see it.
 * SEE    apps/portal/src/app/providers.tsx
 * TRADE-OFF  Tooltips are hidden by default; anything essential must be visible text.
 * SAY IT "Tooltips must open on keyboard focus too, not only on hover."
 */
import { Tooltip as RadixTooltip } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';

export const TooltipProvider = RadixTooltip.Provider;

export interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
}

/**
 * Wraps one element and shows `content` on hover or focus.
 * @example
 * <Tooltip content="Copy id"><IconButton label="Copy" icon={<Copy />} /></Tooltip>
 */
export function Tooltip({ content, children, side = 'top' }: TooltipProps) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          side={side}
          sideOffset={4}
          className="z-(--z-tooltip) max-w-xs rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md"
        >
          {content}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}

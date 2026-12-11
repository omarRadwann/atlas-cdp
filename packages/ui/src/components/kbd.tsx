/**
 * WHAT   `Kbd`: shows a keyboard key, e.g. Ctrl K.
 * TOPIC  Semantic HTML (`<kbd>`).
 * WHY    Keyboard shortcuts should look like keys, and screen readers know the <kbd> element.
 * HOW    A styled <kbd> element.
 * SEE    apps/portal/src/shell/AppLayout.tsx
 * TRADE-OFF  None worth noting; it is a styled element.
 * SAY IT "Use semantic elements like <kbd> before reaching for ARIA."
 */
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/** A keyboard key label. @example <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> */
export function Kbd({ className, ...props }: ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 items-center rounded border bg-muted px-1.5 font-mono text-[0.7rem] text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

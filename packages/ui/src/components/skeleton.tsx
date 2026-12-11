/**
 * WHAT   `Skeleton`: a grey placeholder shaped like content that is loading.
 * WHY    Skeletons keep the layout stable (no jump when data arrives) and feel faster than spinners.
 * TOPIC  Loading states; reduced motion.
 * HOW    A pulsing block, hidden from screen readers; the pulse stops for reduced-motion users.
 *        Pair it with an `aria-busy` container or a visually hidden "Loading" text.
 * SEE    packages/ui/src/components/spinner.tsx
 * TRADE-OFF  Skeletons promise a layout; if the real content differs a lot, the page still jumps.
 * SAY IT "Skeletons reduce layout shift; spinners only say "wait"."
 */
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/** A loading placeholder. @example <Skeleton className="h-4 w-32" /> */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      aria-hidden
      className={cn('animate-pulse rounded-md bg-muted motion-reduce:animate-none', className)}
      {...props}
    />
  );
}

/**
 * WHAT   `Spinner`: a small loading indicator with an accessible label.
 * TOPIC  Loading states; live regions.
 * HOW    `role="status"` makes screen readers announce the label politely.
 * SEE    packages/ui/src/components/skeleton.tsx
 * WHY    Some waits have no layout to sketch; a spinner with a spoken label is the fallback.
 * TRADE-OFF  A spinner says nothing about progress; prefer skeletons where the layout is known.
 * SAY IT "Every loading indicator needs a text alternative."
 */
import { LoaderCircle } from 'lucide-react';
import { cn } from '../lib/cn.ts';

/** A spinning loader. @example <Spinner label="Loading customers" /> */
export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-muted-foreground', className)}>
      <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

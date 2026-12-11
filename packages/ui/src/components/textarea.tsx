/**
 * WHAT   `Textarea`: a styled multi-line input.
 * TOPIC  Design system primitives.
 * HOW    Shares the input look; height grows with content where `field-sizing` is supported.
 * SEE    packages/ui/src/components/input.tsx
 * WHY    Multi-line text (notes, descriptions) needs the same look as single-line inputs.
 * TRADE-OFF  field-sizing auto-grow is not in every browser yet; it falls back to a fixed height.
 * SAY IT "Reuse the same tokens for every input so forms feel consistent."
 */
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * A multi-line text input.
 * @example
 * <Textarea rows={4} placeholder="Notes" />
 */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm [field-sizing:content] placeholder:text-muted-foreground disabled:opacity-50 aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  );
}

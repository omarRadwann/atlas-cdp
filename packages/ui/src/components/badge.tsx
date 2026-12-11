/**
 * WHAT   `Badge`: a small label for status, tier or counts.
 * TOPIC  Design system: `cva` variants.
 * HOW    Tone variants map to soft background + strong text pairs with enough contrast.
 * SEE    packages/ui/src/components/button.tsx
 * WHY    Status labels must look the same everywhere and keep readable contrast.
 * TRADE-OFF  Fixed tones limit colours on purpose; a custom colour goes through className.
 * SAY IT "Soft background plus strong text gives status colour without losing contrast."
 */
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const badgeVariants = cva('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium', {
  variants: {
    tone: {
      neutral: 'border-transparent bg-muted text-foreground',
      primary: 'border-transparent bg-primary-soft text-primary-soft-foreground',
      success: 'border-transparent bg-success-soft text-success',
      warning: 'border-transparent bg-warning-soft text-warning',
      danger: 'border-transparent bg-danger-soft text-danger',
      outline: 'text-foreground',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

/**
 * A small status label.
 * @example
 * <Badge tone="success">Active</Badge>
 */
export function Badge({ className, tone, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

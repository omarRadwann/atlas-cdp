/**
 * WHAT   `Label`: a form label on Radix Label.
 * WHY    Clicking a label should focus its control, and every control needs a visible name.
 * TOPIC  Accessibility: labels; Radix primitives.
 * HOW    Radix Label renders a native <label> and prevents text selection on double click.
 * SEE    packages/ui/src/components/form-field.tsx
 * TRADE-OFF  Radix Label adds little over <label>; we use it for consistency with other Radix parts.
 * SAY IT "Every form control needs a programmatic label, not just nearby text."
 */
import { Label as RadixLabel } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/**
 * A label for a form control.
 * @example
 * <Label htmlFor="email">Email</Label>
 */
export function Label({ className, ...props }: ComponentProps<typeof RadixLabel.Root>) {
  return <RadixLabel.Root className={cn('text-sm font-medium leading-none', className)} {...props} />;
}

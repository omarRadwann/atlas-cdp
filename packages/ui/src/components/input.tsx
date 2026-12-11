/**
 * WHAT   `Input`: a styled text input.
 * WHY    Same look, focus ring and invalid state everywhere.
 * TOPIC  Design system primitives; `aria-invalid` styling.
 * HOW    Styles react to `aria-invalid="true"`, so the error look and the screen reader
 *        state come from one attribute and cannot drift apart.
 *        Works with react-hook-form's `register()` because `ref` is a normal prop in React 19.
 * SAY IT "Style from ARIA state, so visual state and accessible state are the same thing."
 * SEE    packages/ui/src/components/form-field.tsx
 * TRADE-OFF  A thin wrapper adds little logic; it exists so every input looks the same.
 */
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const inputClasses =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger';

/**
 * A text input.
 * @example
 * <Input type="search" placeholder="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
 */
export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return <input type={type} className={cn(inputClasses, className)} {...props} />;
}

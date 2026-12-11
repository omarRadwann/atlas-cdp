/**
 * WHAT   `cn()`: joins class names and resolves Tailwind conflicts.
 * WHY    Components have default classes, and callers pass extra ones. Without merging,
 *        `p-2` from the component and `p-4` from the caller both apply and the winner
 *        depends on CSS order, not on intent.
 * TOPIC  Styling: clsx + tailwind-merge (the shadcn/ui pattern).
 * HOW    `clsx` handles conditionals (`{ 'opacity-50': disabled }`); `twMerge` keeps the last
 *        class of each conflicting group, so the caller's `p-4` wins.
 * TRADE-OFF  tailwind-merge adds a few KB and some run-time work per render.
 * SAY IT "cn lets a caller override a component's Tailwind classes predictably."
 * SEE    learn/design-system/cva-variants
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges class names; later Tailwind classes win over earlier conflicting ones.
 * @example
 * cn('px-2 py-1', isActive && 'bg-primary', className)
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

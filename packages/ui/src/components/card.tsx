/**
 * WHAT   `Card` and its parts: header, title, description, content, footer.
 * TOPIC  Design system: layout primitives; compound components without state.
 * HOW    Plain styled elements. The title level is chosen by the caller (`as`) so the page
 *        keeps a correct heading order.
 * SEE    apps/portal/src/shell/pages/HomePage.tsx
 * WHY    Many pages group content in boxes; one Card keeps spacing and borders consistent.
 * TRADE-OFF  Small parts (header, title, content) are more verbose than one prop-driven Card, but they compose freely.
 * SAY IT "Let the caller choose the heading level, so the page outline stays correct."
 */
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/** A bordered surface. @example <Card><CardHeader><CardTitle>Customers</CardTitle></CardHeader></Card> */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-lg border bg-surface text-surface-foreground shadow-sm', className)} {...props} />;
}

/** Top area of a card. @example <CardHeader>...</CardHeader> */
export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...props} />;
}

/**
 * The card heading. Pick the level that fits the page outline.
 * @example <CardTitle as="h2">Segments</CardTitle>
 */
export function CardTitle({
  className,
  as: Tag = 'h3',
  ...props
}: ComponentProps<'h3'> & { as?: 'h1' | 'h2' | 'h3' | 'h4' }) {
  return <Tag className={cn('font-semibold leading-tight', className)} {...props} />;
}

/** Muted text under the title. @example <CardDescription>Build audiences</CardDescription> */
export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

/** Main area. @example <CardContent>...</CardContent> */
export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-5 pt-0', className)} {...props} />;
}

/** Bottom row, usually actions. @example <CardFooter><Button>Open</Button></CardFooter> */
export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center gap-2 p-5 pt-0', className)} {...props} />;
}

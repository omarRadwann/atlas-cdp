/**
 * WHAT   `EmptyState`: what to show when a list has no items.
 * WHY    A blank area looks broken. An empty state explains why and offers the next step.
 * TOPIC  UX states: empty, loading, error, success.
 * SEE    packages/ui/src/components/error-state.tsx
 * HOW    A dashed box with an icon, a title, an optional description and an optional action button.
 * TRADE-OFF  A generic empty state is less specific than a custom illustration per page.
 * SAY IT "An empty list should explain itself and offer the next step."
 */
import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.ts';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** A friendly "nothing here" block. @example <EmptyState title="No segments yet" action={<Button>Create</Button>} /> */
export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center', className)}>
      <div className="text-muted-foreground [&_svg]:size-8" aria-hidden>
        {icon ?? <Inbox />}
      </div>
      <p className="font-medium">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

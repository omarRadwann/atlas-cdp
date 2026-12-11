/**
 * WHAT   `ErrorState`: a clear error message with an optional retry button.
 * WHY    Every data view can fail. Users need to know what happened and what they can do.
 * TOPIC  UX states; error boundaries and query errors.
 * HOW    `role="alert"` announces the error. `onRetry` usually calls a query's `refetch` or
 *        an error boundary's reset.
 * SEE    apps/portal/src/app/errors/RouteErrorBoundary.tsx
 * TRADE-OFF  One generic error block cannot explain every failure; callers pass the specific message.
 * SAY IT "Every error UI says what happened and offers a way forward."
 */
import { TriangleExclamationPoint } from 'lucide-react';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';

export interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

/** An error block. @example <ErrorState title="Could not load" description={msg} onRetry={refetch} /> */
export function ErrorState({ title, description, onRetry, retryLabel = 'Try again', className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-2 rounded-lg border border-danger/40 bg-danger-soft p-8 text-center',
        className,
      )}
    >
      <TriangleExclamationPoint className="size-8 text-danger" aria-hidden />
      <p className="font-medium">{title}</p>
      {description ? <p className="max-w-md text-sm text-muted-foreground">{description}</p> : null}
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-2">
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

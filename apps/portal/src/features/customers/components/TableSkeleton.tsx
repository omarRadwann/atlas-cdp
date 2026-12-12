/**
 * WHAT   `TableSkeleton`: grey placeholder rows shown while the first page of customers loads.
 * TOPIC  Loading states: skeletons keep the layout stable so nothing jumps when data arrives.
 * HOW    A polite status text is announced to screen readers; the grey bars are hidden from them.
 */
import { Skeleton } from '@atlas/ui';

/** Placeholder rows with an announced label. @example <TableSkeleton label="Loading customers" rows={8} /> */
export function TableSkeleton({ label, rows = 8 }: { label: string; rows?: number }) {
  return (
    <div className="grid gap-2 rounded-md border p-3">
      <p role="status" className="sr-only">
        {label}
      </p>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-8 w-full" />
      ))}
    </div>
  );
}

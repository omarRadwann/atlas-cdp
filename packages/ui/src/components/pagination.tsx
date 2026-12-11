/**
 * WHAT   `Pagination`: previous/next buttons and a "page X of Y" text.
 * WHY    Offset-paged tables need a compact, accessible pager.
 * TOPIC  Controlled components; pure helper for page math.
 * HOW    Fully controlled: the parent owns `page` (usually in the URL) and gets `onPageChange`.
 *        The arrows flip in RTL because "previous" points to the right in Arabic.
 * SEE    apps/portal/src/features/customers (Stage 2)
 * TRADE-OFF  Previous/next only is simple; page number buttons help jumping but crowd small screens.
 * SAY IT "Controlled pagination keeps the page in the URL, owned by the parent."
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './icon-button.tsx';

/** Number of pages for a total. @example pageCount(101, 50) // 3 */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  labels?: { nav?: string; previous?: string; next?: string; status?: (page: number, pages: number) => string };
}

/** A pager. @example <Pagination page={2} pageSize={50} total={100000} onPageChange={setPage} /> */
export function Pagination({ page, pageSize, total, onPageChange, labels = {} }: PaginationProps) {
  const pages = pageCount(total, pageSize);
  const status = labels.status ?? ((p: number, n: number) => `Page ${String(p)} of ${String(n)}`);
  return (
    <nav aria-label={labels.nav ?? 'Pagination'} className="flex items-center gap-2">
      <IconButton
        label={labels.previous ?? 'Previous page'}
        icon={<ChevronLeft />}
        mirrorInRtl
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      />
      <span className="text-sm tabular-nums" aria-live="polite">
        {status(page, pages)}
      </span>
      <IconButton
        label={labels.next ?? 'Next page'}
        icon={<ChevronRight />}
        mirrorInRtl
        variant="outline"
        size="sm"
        disabled={page >= pages}
        onClick={() => onPageChange(page + 1)}
      />
    </nav>
  );
}

/**
 * WHAT   `Sheet`: a panel that slides in from the side (a Radix Dialog with another layout).
 * WHY    Detail panels and the mobile navigation should not cover the whole screen.
 * TOPIC  Reuse by composition; logical sides for RTL.
 * HOW    Same Radix Dialog behaviour; `side="end"` means right in English and left in Arabic,
 *        because we position with logical properties (`end-0`), not `right-0`.
 * SAY IT "Use start/end instead of left/right and RTL works without extra code."
 * SEE    packages/ui/src/components/dialog.tsx
 * TRADE-OFF  A sheet covers part of the page and is modal; a non-modal side panel would keep the page usable.
 */
import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';
import { DialogOverlay } from './dialog.tsx';

export const Sheet = RadixDialog.Root;
export const SheetTrigger = RadixDialog.Trigger;
export const SheetClose = RadixDialog.Close;
export const SheetTitle = RadixDialog.Title;
export const SheetDescription = RadixDialog.Description;

/**
 * The sliding panel.
 * @example
 * <Sheet><SheetTrigger asChild><Button>Menu</Button></SheetTrigger>
 *   <SheetContent side="start"><SheetTitle>Menu</SheetTitle>...</SheetContent></Sheet>
 */
export function SheetContent({
  side = 'end',
  className,
  children,
  closeLabel = 'Close',
  ...props
}: ComponentProps<typeof RadixDialog.Content> & { side?: 'start' | 'end'; closeLabel?: string }) {
  return (
    <RadixDialog.Portal>
      <DialogOverlay />
      <RadixDialog.Content
        className={cn(
          'fixed inset-y-0 z-(--z-modal) flex w-80 max-w-[90vw] flex-col gap-4 border bg-surface p-6 text-surface-foreground shadow-lg',
          side === 'end' ? 'end-0 border-s' : 'start-0 border-e',
          className,
        )}
        {...props}
      >
        {children}
        <RadixDialog.Close
          aria-label={closeLabel}
          className="absolute end-4 top-4 rounded-sm opacity-70 hover:opacity-100"
        >
          <X className="size-4" aria-hidden />
        </RadixDialog.Close>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}

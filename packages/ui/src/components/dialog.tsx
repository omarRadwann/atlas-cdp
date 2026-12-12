/**
 * WHAT   `Dialog`: a modal window (Radix Dialog) as compound components.
 * WHY    Modals are hard to get right: focus trap, Escape to close, focus return,
 *        `aria-modal`, scroll lock. Radix does all of it.
 * TOPIC  Compound components; focus management; portals.
 * HOW    `<Dialog>` holds state; parts (`DialogTrigger`, `DialogContent`, `DialogTitle`...)
 *        talk through context, so the caller arranges them freely.
 *        PITFALL: every dialog needs a `DialogTitle`, even a visually hidden one, or screen
 *        readers announce an unnamed dialog (Radix warns in the console).
 *        `mustChoose` is for dialogs that need an answer (save conflicts): it turns off Escape,
 *        outside clicks and the corner close button, so the only way out is a real choice.
 * TRADE-OFF  Compound APIs are flexible but wordier than `<Dialog title body />`.
 * SAY IT "Compound components share state through context so the caller controls the layout."
 * SEE    learn/patterns/compound-components
 */
import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

/** Dimmed backdrop behind dialogs and sheets. @example <DialogOverlay /> */
export function DialogOverlay({ className, ...props }: ComponentProps<typeof RadixDialog.Overlay>) {
  return <RadixDialog.Overlay className={cn('fixed inset-0 z-(--z-overlay) bg-black/50', className)} {...props} />;
}

/**
 * The dialog panel, centred, with a close button.
 * @example
 * <Dialog><DialogTrigger asChild><Button>Open</Button></DialogTrigger>
 *   <DialogContent><DialogTitle>Delete?</DialogTitle>...</DialogContent></Dialog>
 */
export function DialogContent({
  className,
  children,
  closeLabel = 'Close',
  mustChoose = false,
  onEscapeKeyDown,
  onInteractOutside,
  ...props
}: ComponentProps<typeof RadixDialog.Content> & {
  closeLabel?: string;
  /**
   * The user must pick one of the dialog's own buttons (e.g. a save conflict): Escape and
   * clicks outside do nothing, and there is no corner close button.
   */
  mustChoose?: boolean;
}) {
  return (
    <RadixDialog.Portal>
      <DialogOverlay />
      <RadixDialog.Content
        className={cn(
          'fixed start-1/2 top-1/2 z-(--z-modal) grid w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border bg-surface p-6 text-surface-foreground shadow-lg rtl:translate-x-1/2',
          className,
        )}
        onEscapeKeyDown={(event) => {
          // WHY preventDefault: Radix closes on Escape unless the event is cancelled.
          if (mustChoose) event.preventDefault();
          onEscapeKeyDown?.(event);
        }}
        onInteractOutside={(event) => {
          if (mustChoose) event.preventDefault();
          onInteractOutside?.(event);
        }}
        {...props}
      >
        {children}
        {mustChoose ? null : (
          <RadixDialog.Close
            aria-label={closeLabel}
            className="absolute end-4 top-4 rounded-sm opacity-70 hover:opacity-100"
          >
            <X className="size-4" aria-hidden />
          </RadixDialog.Close>
        )}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}

/** Title of a dialog (required for accessibility). @example <DialogTitle>Rename</DialogTitle> */
export function DialogTitle({ className, ...props }: ComponentProps<typeof RadixDialog.Title>) {
  return <RadixDialog.Title className={cn('text-lg font-semibold', className)} {...props} />;
}

/** Description under the title. @example <DialogDescription>This cannot be undone.</DialogDescription> */
export function DialogDescription({ className, ...props }: ComponentProps<typeof RadixDialog.Description>) {
  return <RadixDialog.Description className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

/** Button row at the bottom. @example <DialogFooter><Button>OK</Button></DialogFooter> */
export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} />;
}

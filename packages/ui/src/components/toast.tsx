/**
 * WHAT   `Toaster`: shows a list of toast messages (Radix Toast).
 * WHY    Short confirmations and errors ("Saved", "Network problem") without blocking the user.
 * TOPIC  Controlled components; separation of state and view; live regions.
 * HOW    The Toaster does not own the list. The app keeps toasts in Redux and passes them in;
 *        Toaster calls `onDismiss(id)` when one closes. Radix handles swipe, timers, pause on
 *        hover, F8 to focus the region, and announcing to screen readers.
 * TRADE-OFF  A controlled list means a little wiring in the app, but toasts become plain data
 *        that any code (even Redux middleware) can create.
 * SAY IT "The design system renders toasts; the app decides which toasts exist."
 * SEE    apps/portal/src/app/store/notifications-slice.ts
 */
import { X } from 'lucide-react';
import { Toast as RadixToast } from 'radix-ui';
import { cn } from '../lib/cn.ts';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: 'info' | 'success' | 'error';
}

export interface ToasterProps {
  toasts: readonly ToastItem[];
  onDismiss: (id: string) => void;
  /** Milliseconds before a toast closes. Default 5000. */
  duration?: number;
  closeLabel?: string;
  /** Accessible label of the toast region. */
  label?: string;
}

/**
 * Renders toasts in a corner region.
 * @example
 * <Toaster toasts={toasts} onDismiss={(id) => dispatch(dismissToast(id))} />
 */
export function Toaster({
  toasts,
  onDismiss,
  duration = 5000,
  closeLabel = 'Dismiss',
  label = 'Notifications',
}: ToasterProps) {
  return (
    <RadixToast.Provider duration={duration} label={label}>
      {toasts.map((toast) => (
        <RadixToast.Root
          key={toast.id}
          // An error is announced at once ("foreground"); others wait for a pause.
          type={toast.tone === 'error' ? 'foreground' : 'background'}
          onOpenChange={(open) => {
            if (!open) onDismiss(toast.id);
          }}
          className={cn(
            'relative grid gap-1 rounded-md border bg-surface p-4 pe-10 text-surface-foreground shadow-lg',
            toast.tone === 'error' && 'border-danger',
            toast.tone === 'success' && 'border-success',
          )}
        >
          <RadixToast.Title className="text-sm font-semibold">{toast.title}</RadixToast.Title>
          {toast.description ? (
            <RadixToast.Description className="text-sm text-muted-foreground">
              {toast.description}
            </RadixToast.Description>
          ) : null}
          <RadixToast.Close
            aria-label={closeLabel}
            className="absolute end-2 top-2 rounded-sm p-1 opacity-70 hover:opacity-100"
          >
            <X className="size-4" aria-hidden />
          </RadixToast.Close>
        </RadixToast.Root>
      ))}
      <RadixToast.Viewport className="fixed bottom-0 end-0 z-(--z-toast) flex w-96 max-w-[100vw] flex-col gap-2 p-4 outline-none" />
    </RadixToast.Provider>
  );
}

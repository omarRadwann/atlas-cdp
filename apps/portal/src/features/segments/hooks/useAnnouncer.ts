/**
 * WHAT   `useAnnouncer`: lets any builder component speak a short message to screen readers.
 * WHY    Moving a rule with the keyboard changes the page without moving focus to anything
 *        new. A blind user needs to hear "Moved to position 2 in group 1".
 * TOPIC  Accessibility: ARIA live regions; context for a cross-cutting service.
 * HOW    `AnnouncerContext` holds an `announce(text)` function. `LiveAnnouncer` (component)
 *        owns the text state and renders one polite live region; screen readers read any
 *        text change in it.
 * TRADE-OFF  One shared region avoids many competing live regions; messages that arrive in
 *        the same instant replace each other (fine for short status updates).
 * SAY IT "A live region announces changes that do not move focus."
 * SEE    apps/portal/src/features/segments/components/LiveAnnouncer.tsx
 */
import { createContext, use } from 'react';

/** The announce function. The default does nothing, so components also work without a region. */
export const AnnouncerContext = createContext<(message: string) => void>(() => undefined);

/**
 * Returns `announce(text)` for the nearest live region.
 * @example const announce = useAnnouncer(); announce('Rule removed');
 */
export function useAnnouncer(): (message: string) => void {
  return use(AnnouncerContext);
}

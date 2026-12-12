/**
 * WHAT   `LiveAnnouncer`: provides `announce()` and renders the polite live region.
 * WHY    Keyboard moves, removals, undo and paste do not move focus; screen reader users still
 *        need to know what happened. Shared: the segment builder and the pipeline editor use it.
 * TOPIC  Accessibility: `aria-live="polite"`; Provider pattern.
 * HOW    Keeps the last message in state. A counter in the key forces React to replace the
 *        text node, so the same message twice ("Moved") is announced twice.
 * TRADE-OFF  Polite messages wait for the screen reader to finish talking; assertive ones
 *        would interrupt, which is too loud for routine edits.
 * SAY IT "Polite live regions report status without stealing focus."
 * SEE    apps/portal/src/shared/a11y/useAnnouncer.ts, apps/portal/src/features/segments/components/SegmentBuilder.tsx,
 *        apps/portal/src/features/pipelines/components/PipelineEditor.tsx
 */
import { useCallback, useState, type ReactNode } from 'react';
import { AnnouncerContext } from './useAnnouncer.ts';

/**
 * Wraps children with an announcer and renders the live region.
 * @example <LiveAnnouncer><SegmentBuilder /></LiveAnnouncer>
 */
export function LiveAnnouncer({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState({ text: '', n: 0 });
  // WHY useCallback: the function is a context value; a new one each render would re-render every consumer.
  const announce = useCallback((text: string) => {
    setMessage((previous) => ({ text, n: previous.n + 1 }));
  }, []);
  return (
    <AnnouncerContext value={announce}>
      {children}
      <div aria-live="polite" aria-atomic="true" className="sr-only" data-testid="live-announcer">
        <span key={message.n}>{message.text}</span>
      </div>
    </AnnouncerContext>
  );
}

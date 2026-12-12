/**
 * WHAT   Status messages for the live connection: connecting, reconnecting, closed, paused,
 *        "caught up on N events" and "resynced from a snapshot".
 * WHY    Live data that silently stops is worse than no data. The reader must always know
 *        whether the numbers are moving, paused or stale, and when a gap was repaired.
 * TOPIC  Connection state machine in the UI (`useRealtimeStatus`); `role="status"` live
 *        regions; primitive Zustand selectors.
 * HOW    - Status comes from the shared client via `useSyncExternalStore`
 *          (`idle | connecting | open | reconnecting | closed`).
 *        - Pause, catch-up and resync info come from the live store with one selector each,
 *          so the banner re-renders only when one of those values changes.
 *        - All messages sit in one `role="status"` region: screen readers announce changes
 *          politely without moving focus.
 * TRADE-OFF  Messages stay until the state changes (or the reader dismisses the catch-up
 *        note). Auto-hiding toasts are easy to miss when you look away from a live screen.
 * SAY IT "Make every connection state visible; a silent stale dashboard is a bug."
 * SEE    apps/portal/src/shared/realtime/connection-machine.ts, apps/portal/src/features/live-dashboard/store.ts
 */
import { Button } from '@atlas/ui';
import { CircleExclamationPoint, Pause, RefreshCw, Wifi, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'zustand';
import { useRealtimeStatus } from '@/shared/realtime/hooks.ts';
import { getFormatters } from '../lib/format.ts';
import { useLiveRuntime } from '../runtime.ts';

type Tone = 'warning' | 'danger' | 'info';

const toneClass: Record<Tone, string> = {
  warning: 'border-warning/40 bg-warning-soft',
  danger: 'border-danger/40 bg-danger-soft',
  info: 'border-border bg-muted',
};

function Message({ tone, icon, children }: { tone: Tone; icon: ReactNode; children: ReactNode }) {
  return (
    <div className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${toneClass[tone]}`}>
      {icon}
      {children}
    </div>
  );
}

/**
 * The banner area above the dashboard.
 * @example <ConnectionBanner />
 */
export function ConnectionBanner() {
  const { t, i18n } = useTranslation('live-dashboard');
  const { store } = useLiveRuntime();
  const status = useRealtimeStatus();
  const paused = useStore(store, (s) => s.holds.user);
  const caughtUp = useStore(store, (s) => s.caughtUp);
  const resyncs = useStore(store, (s) => s.resyncs);
  const lastResyncAt = useStore(store, (s) => s.lastResyncAt);
  const f = getFormatters(i18n.language);

  return (
    <div role="status" className="grid gap-2 empty:hidden">
      {status === 'reconnecting' ? (
        <Message
          tone="warning"
          icon={<RefreshCw className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
        >
          {t('connection.reconnecting')}
        </Message>
      ) : null}
      {status === 'connecting' || status === 'idle' ? (
        <Message tone="info" icon={<Wifi className="size-4" aria-hidden />}>
          {t('connection.connecting')}
        </Message>
      ) : null}
      {status === 'closed' ? (
        <Message tone="danger" icon={<CircleExclamationPoint className="size-4" aria-hidden />}>
          {t('connection.closed')}
        </Message>
      ) : null}
      {paused ? (
        <Message tone="info" icon={<Pause className="size-4" aria-hidden />}>
          {t('connection.paused')}
        </Message>
      ) : null}
      {caughtUp !== null && caughtUp > 0 ? (
        <Message tone="info" icon={<RefreshCw className="size-4" aria-hidden />}>
          <span className="flex-1">{t('connection.caughtUp', { value: f.integer.format(caughtUp) })}</span>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('connection.dismiss')}
            onClick={() => {
              store.getState().dismissCaughtUp();
            }}
          >
            <X aria-hidden />
          </Button>
        </Message>
      ) : null}
      {resyncs > 0 && lastResyncAt !== null ? (
        <Message tone="info" icon={<RefreshCw className="size-4" aria-hidden />}>
          {t('connection.resynced', {
            value: f.integer.format(resyncs),
            time: f.timeWithSeconds.format(lastResyncAt),
          })}
        </Message>
      ) : null}
    </div>
  );
}

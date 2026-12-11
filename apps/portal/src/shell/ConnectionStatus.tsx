/**
 * WHAT   A small indicator of the live connection status (Live, Reconnecting, Offline...).
 * WHY    Real-time apps must tell users when data may be stale.
 * TOPIC  `useSyncExternalStore` (through `useRealtimeStatus`); live regions.
 * HOW    The dot colour and text come from the status; `role="status"` announces changes politely.
 * SEE    apps/portal/src/shared/realtime/hooks.ts
 * TRADE-OFF  A live region that changes often can be noisy for screen readers; status changes here are rare.
 * SAY IT "Real-time UIs must show connection state, because stale data looks like live data."
 */
import { cn } from '@atlas/ui';
import { useTranslation } from 'react-i18next';
import { useRealtimeStatus } from '@/shared/realtime/hooks.ts';

const DOT = {
  idle: 'bg-muted-foreground',
  connecting: 'bg-warning animate-pulse',
  open: 'bg-success',
  reconnecting: 'bg-warning animate-pulse',
  closed: 'bg-danger',
} as const;

/** Connection indicator. @example <ConnectionStatus /> */
export function ConnectionStatus() {
  const status = useRealtimeStatus();
  const { t } = useTranslation();
  const label = t(`connection.${status}`);
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      title={t('connection.label', { status: label })}
    >
      <span aria-hidden className={cn('size-2 rounded-full motion-reduce:animate-none', DOT[status])} />
      <span className="sr-only">{t('connection.label', { status: label })}</span>
      <span aria-hidden className="hidden sm:inline">
        {label}
      </span>
    </span>
  );
}

/**
 * WHAT   A thin progress bar at the top while a route is loading (lazy chunk or loader).
 * WHY    Lazy routes take time on first visit; the user needs feedback that the click worked.
 * TOPIC  React Router `useNavigation` (pending UI in the data router).
 * HOW    `navigation.state` is 'loading' between the click and the new page. We show a bar
 *        and announce "Loading page" to screen readers.
 * SEE    apps/portal/src/app/router.tsx
 * TRADE-OFF  A global bar is coarse; per-panel skeletons give better feedback for slow data.
 * SAY IT "useNavigation tells you a route is loading, so you can show pending UI without local state."
 */
import { useTranslation } from 'react-i18next';
import { useNavigation } from 'react-router';

/** Route loading indicator. @example <PendingBar /> */
export function PendingBar() {
  const navigation = useNavigation();
  const { t } = useTranslation();
  if (navigation.state === 'idle') return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-(--z-toast) h-0.5 overflow-hidden bg-primary-soft">
      <div className="h-full w-1/3 animate-pulse bg-primary motion-reduce:animate-none" />
      <span className="sr-only">{t('shell.loading')}</span>
    </div>
  );
}

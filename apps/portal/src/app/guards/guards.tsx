/**
 * WHAT   Route guards: `RequireSession`, `RequirePermission`, `RequireFlag` and `FeatureGuard`.
 * WHY    Pages must not render for users who cannot use them. The guard shows a clear reason
 *        (sign in, no access, switched off) instead of a broken page.
 * TOPIC  Routing: layout routes as guards; `<Navigate>`; permissions and feature flags.
 * HOW    Each guard is a layout component: it renders `<Outlet />` (the child routes) when
 *        allowed, or something else when not. `FeatureGuard` combines the permission and flag
 *        checks for a manifest and wraps that feature's routes.
 *        UI guards are for experience only: the mock server still answers 403.
 *        `RequireSession` follows the session machine: 'restoring' -> spinner, 'anonymous' ->
 *        sign-in, 'restore-failed' -> a full-page error with Retry (the token is kept).
 * TRADE-OFF  Guards in components run after the route matched; a loader-based guard could
 *        redirect before rendering, but cannot read the Redux store as simply.
 * SAY IT "Guards are layout routes that render the Outlet only when the user may see it."
 * SEE    apps/portal/src/app/router.tsx, learn/state/redux-toolkit
 */
import type { FlagKey, Permission } from '@atlas/domain';
import { Button, ErrorState, Spinner } from '@atlas/ui';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { FeatureManifest } from '@/shared/feature/manifest.ts';
import { ForbiddenPage, NotFoundPage } from '@/shell/pages/StatusPages.tsx';
import { selectFlagEnabled } from '../store/flags-slice.ts';
import { restoreSession, signOut } from '../store/session-slice.ts';
import { useAppDispatch, useAppSelector, useFlag, useHasPermission } from '../store/hooks.ts';

/** Renders children routes only for signed-in users. @example { element: <RequireSession />, children } */
export function RequireSession() {
  const status = useAppSelector((state) => state.session.status);
  const error = useAppSelector((state) => state.session.error);
  const dispatch = useAppDispatch();
  const location = useLocation();
  const { t } = useTranslation();
  if (status === 'restore-failed') {
    // WHY a full page and not a redirect: the server could not answer, so we do not know if the
    // user is signed in. Sending them to /sign-in would hide the real problem and lose the token.
    return (
      <main className="grid min-h-dvh place-items-center p-4">
        <div className="grid w-full max-w-md gap-3">
          <h1 className="sr-only">{t('session.restoreFailedTitle')}</h1>
          <ErrorState
            title={t('session.restoreFailedTitle')}
            description={t('session.restoreFailedBody', { message: error ?? '' })}
            retryLabel={t('session.retry')}
            onRetry={() => void dispatch(restoreSession())}
          />
          <Button variant="ghost" className="justify-self-center" onClick={() => void dispatch(signOut())}>
            {t('session.signOut')}
          </Button>
        </div>
      </main>
    );
  }
  if (status === 'restoring') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner label={t('shell.loading')} />
      </div>
    );
  }
  if (status === 'anonymous') {
    // Remember where the user wanted to go, to return there after sign-in.
    return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** Renders children only with the permission. @example <RequirePermission permission="pipelines:read" /> */
export function RequirePermission({ permission }: { permission: Permission }) {
  const allowed = useHasPermission(permission);
  return allowed ? <Outlet /> : <ForbiddenPage permission={permission} />;
}

/** Renders children only when the flag is on. @example <RequireFlag flag="copilot" /> */
export function RequireFlag({ flag }: { flag: FlagKey }) {
  const enabled = useFlag(flag);
  const status = useAppSelector((state) => state.flags.status);
  const { t } = useTranslation();
  if (status === 'idle' || status === 'loading') return <Spinner label={t('shell.loading')} />;
  return enabled ? <Outlet /> : <NotFoundPage variant="flag-off" flag={flag} />;
}

/** Permission + flag guard for one feature. @example { element: <FeatureGuard feature={f} />, children: f.routes } */
export function FeatureGuard({ feature }: { feature: FeatureManifest }) {
  const allowed = useHasPermission(feature.requiredPermission);
  const flag = feature.flag;
  // Hooks cannot be called conditionally, so the selector handles 'no flag' itself.
  const flagOn = useAppSelector((state) => (flag ? selectFlagEnabled(state, flag) : true));
  const flagsStatus = useAppSelector((state) => state.flags.status);
  const { t } = useTranslation();
  if (!allowed) return <ForbiddenPage permission={feature.requiredPermission} />;
  if (feature.flag) {
    if (flagsStatus === 'idle' || flagsStatus === 'loading') return <Spinner label={t('shell.loading')} />;
    if (!flagOn) return <NotFoundPage variant="flag-off" flag={feature.flag} />;
  }
  return <Outlet />;
}

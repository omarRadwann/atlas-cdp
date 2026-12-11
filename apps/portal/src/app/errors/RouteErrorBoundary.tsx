/**
 * WHAT   The route-level error boundary: shown when a route throws while rendering or loading.
 * WHY    One broken page must not blank the whole app. The shell stays usable and the user
 *        can retry or go home.
 * TOPIC  Error boundaries in React Router (`ErrorBoundary` route field, `useRouteError`).
 * HOW    React Router catches errors from loaders, lazy imports and rendering of a route and
 *        renders this component in its place. `isRouteErrorResponse` detects thrown Responses
 *        (like a 404 from a loader). A failed lazy chunk (after a deploy) is fixed by reloading.
 * TRADE-OFF  Route boundaries are coarse; panels that may fail alone use their own boundary.
 * SAY IT "Every route has an error boundary, so a crash is contained to that route."
 * SEE    apps/portal/src/app/router.tsx, learn/react-internals/error-boundaries
 */
import { ErrorState } from '@atlas/ui';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, useRouteError } from 'react-router';

/** Error UI for a failed route. @example { path: '/', ErrorBoundary: RouteErrorBoundary } */
export function RouteErrorBoundary() {
  const error = useRouteError();
  const { t } = useTranslation();
  const description = isRouteErrorResponse(error)
    ? `${String(error.status)} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : String(error);
  return (
    <div className="p-6">
      <ErrorState
        title={t('errors.routeTitle')}
        description={description}
        retryLabel={t('errors.retry')}
        // A reload also fixes "failed to fetch dynamically imported module" after a deploy.
        onRetry={() => {
          window.location.reload();
        }}
      />
    </div>
  );
}

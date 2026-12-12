/**
 * WHAT   `PanelBoundary`: a card that wraps one Customer 360 panel in its own Suspense boundary
 *        and its own error boundary, with a retry that really refetches.
 * WHY    The profile, the charts and the timeline load from different requests. One slow or
 *        failing request must not blank the whole page: each panel waits and fails on its own.
 * TOPIC  Suspense boundaries; error boundaries (class components); TanStack Query
 *        `QueryErrorResetBoundary` + `useSuspenseQuery`.
 * HOW    Inside the card:  QueryErrorResetBoundary > PanelErrorBoundary > Suspense > panel.
 *        - While a suspense query loads, the nearest Suspense shows the skeleton.
 *        - When it fails, the query throws; the nearest error boundary shows the error.
 *        - "Try again" resets the query's error state AND the boundary, so the panel suspends
 *          and fetches again. Resetting only the boundary would re-throw the cached error.
 *        React has no hook for catching render errors, so the boundary is a small class.
 * TRADE-OFF  More boundaries mean more skeletons popping in at different times. One page-level
 *        boundary is calmer but turns any small failure into a full-page error.
 * SAY IT "A Suspense and an error boundary per panel: slow parts wait alone and broken parts fail alone."
 * SEE    apps/portal/src/features/customers/routes/Customer360Route.tsx, learn/react-internals/suspense-and-use, learn/react-internals/error-boundaries
 */
import { Card, CardContent, CardHeader, CardTitle, ErrorState, Skeleton } from '@atlas/ui';
import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../lib/describe-error.ts';

interface BoundaryProps {
  onReset: () => void;
  fallback: (error: unknown, reset: () => void) => ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  /** Wrapped in an object so that even `throw undefined` counts as an error. */
  failure: { error: unknown } | null;
}

/** A minimal error boundary. Promote to shared if a second feature needs one. */
class PanelErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failure: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { failure: { error } };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    // A real app would report this to an error tracker. The stack helps when reading the console.
    if (import.meta.env.DEV) console.warn('Customer 360 panel failed', error, info.componentStack);
  }

  reset = (): void => {
    this.props.onReset();
    this.setState({ failure: null });
  };

  override render(): ReactNode {
    if (this.state.failure) return this.props.fallback(this.state.failure.error, this.reset);
    return this.props.children;
  }
}

export interface PanelBoundaryProps {
  title: string;
  /** Id for the heading, used by `aria-labelledby` on the panel. */
  id: string;
  children: ReactNode;
  /** Skeleton height while loading. */
  skeletonRows?: number;
  className?: string;
  /** Extra content in the header (e.g. a badge). */
  aside?: ReactNode;
  /** No visible header; the title becomes the region's label (used when the panel holds the page h1). */
  bare?: boolean;
}

/**
 * A titled card whose content suspends and fails on its own.
 * @example
 * <PanelBoundary id="consent" title="Consent"><ConsentPanel customerId={id} /></PanelBoundary>
 */
export function PanelBoundary({ title, id, children, skeletonRows = 3, className, aside, bare = false }: PanelBoundaryProps) {
  const { t } = useTranslation('customers');
  const headingId = `panel-${id}`;
  return (
    <Card
      className={className}
      role="region"
      {...(bare ? { 'aria-label': title } : { 'aria-labelledby': headingId })}
    >
      {bare ? null : (
        <CardHeader className="flex-row items-center justify-between gap-2">
          <CardTitle as="h2" id={headingId} className="text-base">
            {title}
          </CardTitle>
          {aside}
        </CardHeader>
      )}
      <CardContent className={bare ? 'pt-5' : undefined}>
        <QueryErrorResetBoundary>
          {({ reset }) => (
            <PanelErrorBoundary
              onReset={reset}
              fallback={(error, retry) => (
                <ErrorState
                  title={t('states.panelError', { panel: title })}
                  description={describeError(t, error)}
                  retryLabel={t('states.retry')}
                  onRetry={retry}
                />
              )}
            >
              <Suspense
                fallback={
                  <div className="grid gap-2">
                    <p role="status" className="sr-only">
                      {t('states.panelLoading', { panel: title })}
                    </p>
                    {Array.from({ length: skeletonRows }, (_, index) => (
                      <Skeleton key={index} className="h-6 w-full" />
                    ))}
                  </div>
                }
              >
                {children}
              </Suspense>
            </PanelErrorBoundary>
          )}
        </QueryErrorResetBoundary>
      </CardContent>
    </Card>
  );
}

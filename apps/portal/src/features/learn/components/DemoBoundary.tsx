/**
 * WHAT   An error boundary around each lesson demo, with a "Restart the demo" button.
 * WHY    Some demos throw on purpose (the error-boundary lesson) and any demo could have a bug.
 *        A crash must not take down the lesson text, the quiz or the app shell.
 * TOPIC  React error boundaries (still class components in React 19); resetting by key.
 * HOW    `getDerivedStateFromError` switches to the fallback during render. The fallback's
 *        button bumps `attempt`, which is used as the `key` of the children wrapper, so the
 *        whole demo subtree remounts with fresh state.
 * TRADE-OFF  Error boundaries do not catch errors in event handlers or async code; those must
 *        be handled where they happen (try/catch, or set state and throw during render).
 * SAY IT "An error boundary is a try/catch for rendering; reset it by changing a key."
 * SEE    learn/react-internals/error-boundaries
 */
import { ErrorState } from '@atlas/ui';
import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';

export interface DemoBoundaryProps {
  children: ReactNode;
  /** Title of the fallback. */
  title: string;
  /** Text of the fallback. */
  description?: string;
  retryLabel?: string;
  /** Called when a child throws (for logging). */
  onError?: (error: unknown, info: ErrorInfo) => void;
}

interface DemoBoundaryState {
  error: unknown;
  hasError: boolean;
  attempt: number;
}

/**
 * Catches render errors in a demo and offers a restart.
 * @example
 * <DemoBoundary title="The demo crashed"><Demo /></DemoBoundary>
 */
export class DemoBoundary extends Component<DemoBoundaryProps, DemoBoundaryState> {
  override state: DemoBoundaryState = { error: null, hasError: false, attempt: 0 };

  static getDerivedStateFromError(error: unknown): Partial<DemoBoundaryState> {
    return { error, hasError: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private readonly reset = () => {
    this.setState((state) => ({ error: null, hasError: false, attempt: state.attempt + 1 }));
  };

  override render() {
    if (this.state.hasError) {
      const message = this.state.error instanceof Error ? this.state.error.message : undefined;
      return (
        <ErrorState
          title={this.props.title}
          description={[this.props.description, message].filter(Boolean).join(' ')}
          onRetry={this.reset}
          {...(this.props.retryLabel ? { retryLabel: this.props.retryLabel } : {})}
        />
      );
    }
    // A new key after "restart" remounts the demo, so its state starts fresh.
    return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
  }
}

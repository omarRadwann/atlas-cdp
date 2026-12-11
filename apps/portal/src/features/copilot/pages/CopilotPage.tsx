/**
 * WHAT   Route module for /copilot (Stage 1 placeholder).
 * TOPIC  React Router lazy route modules: the module exports `Component`.
 * HOW    React Router imports this file on first visit and renders `Component`.
 * SEE    apps/portal/src/features/copilot/index.ts
 * WHY    The navigation and permissions for copilot work from day one; Stage 2 replaces only this file's content.
 * TRADE-OFF  A placeholder ships no feature value yet, but lets parallel builders start from a working route.
 * SAY IT "Route modules export `Component`, so React Router can lazy-load each page as its own chunk."
 */
import { PlaceholderPage } from '@/shared/components/PlaceholderPage.tsx';

/** The Co-pilot page. @example <Component /> */
export function Component() {
  return <PlaceholderPage featureId="copilot" />;
}

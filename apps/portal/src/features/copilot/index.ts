/**
 * WHAT   Public surface of the Co-pilot feature: its manifest, a lazily loaded panel for other
 *        features (the segment editor uses it), and a hook that says if the co-pilot may be shown.
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 *        Other features may import only this file from here.
 * TOPIC  Feature manifest (open/closed principle); `React.lazy` for a component another feature
 *        embeds; feature flag + permission checks in one place.
 *        Feature topic: parsing to a typed AST, streaming UI, guarded output.
 * HOW    - `routes` use React Router's `lazy`, so the page is a separate chunk.
 *        - `CopilotPanelLazy` is `React.lazy`, so the segment editor pays for the co-pilot code
 *          only when the user opens it. Render it inside `<Suspense>`.
 *        - `useCopilotAvailable` = flag `copilot` on AND permission `copilot:use`.
 * TRADE-OFF  This file is eagerly imported by the registry, so it must stay tiny: no static
 *        import of the panel, only `import()` inside `lazy`.
 * SAY IT "The feature exports a lazy component and an availability hook, never its internals."
 * SEE    apps/portal/src/shared/feature/manifest.ts, apps/portal/src/features/copilot/README.md,
 *        apps/portal/src/features/segments/routes/SegmentEditorRoute.tsx
 */
import { Sparkles } from 'lucide-react';
import { lazy } from 'react';
import { useFlag, useHasPermission } from '@/app/store/hooks.ts';
import { defineFeature } from '@/shared/feature/manifest.ts';

export type { CopilotPanelProps } from './components/CopilotPanel.tsx';

export const feature = defineFeature({
  id: 'copilot',
  titleKey: 'copilot:title',
  descriptionKey: 'copilot:description',
  icon: Sparkles,
  path: '/copilot',
  requiredPermission: 'copilot:use',
  flag: 'copilot',
  navOrder: 60,
  routes: [{ path: 'copilot/*', lazy: () => import('./pages/CopilotPage.tsx') }],
});

/**
 * The co-pilot panel, loaded on first render. Wrap it in `<Suspense>`.
 * @example <Suspense fallback={<Spinner />}><CopilotPanelLazy current={root} ... /></Suspense>
 */
export const CopilotPanelLazy = lazy(() =>
  import('./components/CopilotPanel.tsx').then((module) => ({ default: module.CopilotPanel })),
);

/**
 * True when the co-pilot may be shown: the flag is on and the user has `copilot:use`.
 * @example const showCopilot = useCopilotAvailable();
 */
export function useCopilotAvailable(): boolean {
  // PITFALL: call both hooks every time; `useFlag(...) && useHasPermission(...)` would skip the
  // second hook when the flag is off, and hooks must run in the same order on every render.
  const flagOn = useFlag('copilot');
  const allowed = useHasPermission('copilot:use');
  return flagOn && allowed;
}

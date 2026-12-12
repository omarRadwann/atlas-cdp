/**
 * WHAT   Loads the Study panel only when it is opened.
 * WHY    Most visitors never open it. Its code and all study content must not slow the first load.
 * TOPIC  Code splitting with `React.lazy` + `Suspense`.
 * HOW    `lazy(() => import('./components/StudyPanel.tsx'))` makes the panel (and the content it
 *        imports) a separate chunk. The fallback keeps the panel's width so the page does not jump.
 *        `scripts/check-bundle.mjs` fails the build if the panel chunk lands on the first load.
 * TRADE-OFF  The first open waits for one small download.
 * SAY IT "The panel is React.lazy, so it costs nothing until someone opens it."
 * SEE    apps/portal/src/shell/AppLayout.tsx, apps/portal/scripts/check-bundle.mjs
 */
import { Spinner } from '@atlas/ui';
import { lazy, Suspense } from 'react';
import type { StudyPanelProps } from './components/StudyPanel.tsx';

const StudyPanel = lazy(() => import('./components/StudyPanel.tsx'));

/**
 * The Study panel, loaded on demand.
 * @example {open ? <LazyStudyPanel onClose={close} focusOnOpen /> : null}
 */
export function LazyStudyPanel(props: StudyPanelProps) {
  return (
    <Suspense
      fallback={
        <div className="hidden w-[440px] shrink-0 place-items-center border-s lg:grid print:hidden">
          <Spinner />
        </div>
      }
    >
      <StudyPanel {...props} />
    </Suspense>
  );
}

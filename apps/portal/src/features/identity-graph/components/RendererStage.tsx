/**
 * WHAT   `RendererStage`: the framed area that shows whichever `GraphRenderer` is chosen,
 *        with a Suspense fallback while its lazy chunk loads.
 * WHY    Both pages show a renderer the same way. Swapping renderers must be one prop.
 * TOPIC  Liskov substitution in practice (`definition.Component` is any renderer);
 *        `React.lazy` + `Suspense` boundaries around heavy, code-split widgets.
 * HOW    Looks the renderer up in the registry and renders it with the same props. The
 *        Suspense boundary is local, so the toolbar and panel stay visible while it loads.
 * TRADE-OFF  A local boundary means a small spinner in the stage instead of a page-level
 *        loading state; that is the point (the rest of the page stays usable).
 * SAY IT "Suspense boundaries go around the slow part, not around the whole page."
 * SEE    apps/portal/src/features/identity-graph/renderers/registry.ts
 */
import { Spinner } from '@atlas/ui';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { RENDERERS } from '../renderers/registry.ts';
import type { GraphRendererProps, RendererId } from '../renderers/types.ts';

/**
 * Renders the chosen renderer inside a framed, fixed-height stage.
 * @example <RendererStage rendererId="canvas" {...rendererProps} />
 */
export function RendererStage({ rendererId, ...props }: GraphRendererProps & { rendererId: RendererId }) {
  const { t } = useTranslation('identity-graph');
  const { Component } = RENDERERS[rendererId];
  return (
    <div className="relative h-[62vh] min-h-96 overflow-hidden rounded-lg border bg-background">
      <Suspense
        fallback={
          <div className="grid h-full place-items-center">
            <Spinner label={t('state.loadingRenderer')} />
          </div>
        }
      >
        <Component {...props} />
      </Suspense>
    </div>
  );
}

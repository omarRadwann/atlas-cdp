/**
 * WHAT   Public surface of the Pipelines feature: its manifest (nav entry + lazy routes).
 * WHY    The shell discovers this file by glob and builds the nav entry and routes from it.
 *        Other features may import only this file.
 * TOPIC  Feature manifest (open/closed principle); route-level code splitting. Feature topic:
 *        React Flow (controlled flow, custom nodes and handles, validation, undo/redo).
 * HOW    Two lazy routes: the list (`/pipelines`, light) and the editor (`/pipelines/:id`, which
 *        pulls in React Flow and dagre). Each `lazy` import becomes its own chunk.
 * TRADE-OFF  Two chunks mean one more request when opening the editor, but the list page and
 *        the rest of the app never pay for the canvas library.
 * SAY IT "Routes are lazy, so the heavy canvas library loads only on the page that draws a canvas."
 *        `newPipelineForSegmentPath` is the public way for other features to link here.
 * SEE    apps/portal/src/shared/feature/manifest.ts, apps/portal/src/features/pipelines/README.md
 */
import { Workflow } from 'lucide-react';
import { defineFeature } from '@/shared/feature/manifest.ts';

export const feature = defineFeature({
  id: 'pipelines',
  titleKey: 'pipelines:title',
  descriptionKey: 'pipelines:description',
  icon: Workflow,
  path: '/pipelines',
  requiredPermission: 'pipelines:read',
  navOrder: 40,
  routes: [
    {
      path: 'pipelines',
      children: [
        { index: true, lazy: () => import('./routes/PipelineListRoute.tsx') },
        { path: ':pipelineId', lazy: () => import('./routes/PipelineEditorRoute.tsx') },
      ],
    },
  ],
});

/**
 * Path that opens "New pipeline" pre-filled to feed a segment (for the segment -> pipeline link).
 * @example newPipelineForSegmentPath('Gold fans') // '/pipelines?segment=Gold+fans'
 */
export function newPipelineForSegmentPath(segmentName: string): string {
  return `/pipelines?${new URLSearchParams({ segment: segmentName }).toString()}`;
}

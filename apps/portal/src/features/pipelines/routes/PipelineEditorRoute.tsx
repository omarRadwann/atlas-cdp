/**
 * WHAT   Route module for /pipelines/:pipelineId: loads one pipeline and opens the editor.
 * WHY    The editor needs the saved pipeline before it can create its draft store. Loading,
 *        "not found" and error states must be clear, and React Flow should load only here.
 * TOPIC  React Router lazy route modules; TanStack Query loading/error states; server state
 *        seeding client state once; code splitting (React Flow + dagre load with this chunk).
 * HOW    `useQuery(pipelineDetailQuery)` loads the pipeline. When it arrives, the editor gets a
 *        fresh store (`key={pipeline.id}`). Later refetches do not touch the draft.
 *        Users without `pipelines:write` get a read-only editor (the server would refuse writes anyway).
 * TRADE-OFF  A route `loader` could start the fetch before render. We use the query hook so the
 *        cache, retries and loading UI work the same as in the other features.
 * SAY IT "The route fetches server state once and hands it to a client-side draft store keyed by id."
 * SEE    apps/portal/src/features/pipelines/components/PipelineEditor.tsx, apps/portal/src/features/pipelines/api.ts
 */
import { Button, ErrorState, Skeleton } from '@atlas/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useHasPermission } from '@/app/store/hooks.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { pipelineDetailQuery } from '../api.ts';
import { EditorStoreProvider } from '../components/EditorStoreProvider.tsx';
import { PipelineEditor } from '../components/PipelineEditor.tsx';

/** The editor page. @example { path: ':pipelineId', lazy: () => import('./routes/PipelineEditorRoute.tsx') } */
export function Component() {
  const { t } = useTranslation(['pipelines', 'common']);
  const { pipelineId = '' } = useParams();
  const http = useHttpClient();
  const canWrite = useHasPermission('pipelines:write');
  const query = useQuery(pipelineDetailQuery(http, pipelineId));

  if (query.isPending) {
    return (
      <div className="grid gap-3" aria-busy="true" aria-label={t('editor.loading')}>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[60vh] w-full" />
      </div>
    );
  }

  if (query.isError) {
    const apiError = query.error.apiError;
    const notFound = apiError.kind === 'http' && apiError.status === 404;
    return (
      <div className="grid gap-4">
        <ErrorState
          title={notFound ? t('editor.notFound') : t('editor.loadFailed')}
          {...(apiError.kind === 'aborted' ? {} : { description: apiError.message })}
          {...(notFound
            ? {}
            : { onRetry: () => void query.refetch(), retryLabel: t('errors.retry', { ns: 'common' }) })}
        />
        <Button asChild variant="outline" className="justify-self-start">
          <Link to="/pipelines">{t('editor.backToList')}</Link>
        </Button>
      </div>
    );
  }

  const pipeline = query.data;
  return (
    <section aria-labelledby="pipeline-editor-title" className="grid gap-2">
      <h1 id="pipeline-editor-title" className="sr-only">
        {t('editor.title', { name: pipeline.name })}
      </h1>
      <EditorStoreProvider key={pipeline.id} pipeline={pipeline} readOnly={!canWrite}>
        <PipelineEditor />
      </EditorStoreProvider>
    </section>
  );
}

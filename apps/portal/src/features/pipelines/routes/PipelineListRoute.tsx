/**
 * WHAT   Route module for /pipelines: the list of pipelines and a "New pipeline" dialog.
 * WHY    The entry point of the feature. It must be light: it does NOT import React Flow, so the
 *        canvas chunk loads only when the user opens a pipeline.
 * TOPIC  Code splitting by route; TanStack Query list + mutation + invalidation; loading, empty
 *        and error states; a small form with validation.
 * HOW    `useQuery(pipelineListQuery)` for the list. The dialog posts a new pipeline, puts it
 *        in the detail cache (so the editor opens with no second request), invalidates the list,
 *        then navigates to the editor.
 *        `?segment=<name>` (the segment -> pipeline link) opens the dialog at once with a starter
 *        pipeline whose last node writes to that segment.
 * TRADE-OFF  A plain controlled input instead of react-hook-form: one field does not need a form library.
 * SAY IT "Seed the detail cache from the create response, so navigation to the new item is instant."
 * SEE    apps/portal/src/features/pipelines/api.ts, apps/portal/src/features/pipelines/index.ts
 */
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  Skeleton,
} from '@atlas/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Workflow } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useHasPermission } from '@/app/store/hooks.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { createPipeline, pipelineKeys, pipelineListQuery } from '../api.ts';
import { dateTimeFormat } from '@/shared/lib/intl.ts';

/** The create dialog. `segmentName` comes from the segment -> pipeline link and pre-fills it. */
function NewPipelineDialog({ segmentName }: { readonly segmentName: string | null }) {
  const { t } = useTranslation(['pipelines', 'common']);
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // WHY initial state from the prop: the link opens the dialog once; closing it is then up to the user.
  const [open, setOpen] = useState(segmentName !== null);
  const [name, setName] = useState(segmentName === null ? '' : t('list.fromSegment.name', { segment: segmentName }));
  const [template, setTemplate] = useState<'blank' | 'starter'>('starter');
  const [touched, setTouched] = useState(false);
  const mutation = useMutation({
    mutationFn: () =>
      createPipeline(http, {
        name: name.trim(),
        template,
        ...(template === 'starter' && segmentName !== null ? { segmentName } : {}),
      }),
    onSuccess: async (pipeline) => {
      queryClient.setQueryData(pipelineKeys.detail(pipeline.id), pipeline);
      await queryClient.invalidateQueries({ queryKey: pipelineKeys.lists() });
      setOpen(false);
      await navigate(`/pipelines/${pipeline.id}`);
    },
  });
  const error = touched && name.trim() === '' ? t('list.nameRequired') : undefined;

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    setTouched(true);
    if (name.trim() !== '') mutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          {t('list.new')}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t('list.cancel')}>
        <form className="grid gap-4" onSubmit={onSubmit} noValidate>
          <DialogTitle>{t('list.newTitle')}</DialogTitle>
          <DialogDescription>
            {segmentName === null
              ? t('list.newDescription')
              : t('list.fromSegment.description', { segment: segmentName })}
          </DialogDescription>
          <FormField label={t('list.name')} error={error} required>
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={80}
                onChange={(event) => {
                  setName(event.target.value);
                }}
                onBlur={() => {
                  setTouched(true);
                }}
              />
            )}
          </FormField>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{t('list.template')}</legend>
            <RadioGroup
              value={template}
              onValueChange={(value) => {
                setTemplate(value === 'blank' ? 'blank' : 'starter');
              }}
            >
              {(['starter', 'blank'] as const).map((option) => (
                <div key={option} className="flex items-center gap-2">
                  <RadioGroupItem id={`template-${option}`} value={option} />
                  <Label htmlFor={`template-${option}`}>{t(`list.templates.${option}`)}</Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          {mutation.isError ? (
            <p role="alert" className="text-sm text-danger">
              {mutation.error.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" loading={mutation.isPending}>
              {t('list.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The pipelines list page. @example { index: true, lazy: () => import('./routes/PipelineListRoute.tsx') } */
export function Component() {
  const { t, i18n } = useTranslation(['pipelines', 'common']);
  const http = useHttpClient();
  const canWrite = useHasPermission('pipelines:write');
  const [params] = useSearchParams();
  // Max 60 characters: the limit of the segment-store node's setting.
  const requested = params.get('segment')?.trim().slice(0, 60) ?? '';
  const segmentName = requested === '' ? null : requested;
  const query = useQuery(pipelineListQuery(http));
  const date = dateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <section aria-labelledby="page-title" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="page-title" className="text-2xl font-semibold">
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
        {canWrite ? (
          <NewPipelineDialog segmentName={segmentName} />
        ) : (
          <Badge tone="neutral">{t('list.readOnly')}</Badge>
        )}
      </div>

      {query.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label={t('list.loading')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title={t('list.loadFailed')}
          {...(query.error.apiError.kind === 'aborted' ? {} : { description: query.error.apiError.message })}
          onRetry={() => void query.refetch()}
          retryLabel={t('errors.retry', { ns: 'common' })}
        />
      ) : query.data.length === 0 ? (
        <EmptyState icon={<Workflow />} title={t('list.emptyTitle')} description={t('list.emptyDescription')} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.map((pipeline) => (
            <li key={pipeline.id}>
              <Card className="relative h-full transition-colors hover:bg-muted/50">
                <CardHeader>
                  <CardTitle as="h2" className="text-base">
                    <Link
                      to={`/pipelines/${pipeline.id}`}
                      className="after:absolute after:inset-0 focus-visible:underline"
                    >
                      {pipeline.name}
                    </Link>
                  </CardTitle>
                  <CardDescription>
                    {t('list.counts', { nodes: pipeline.nodeCount, edges: pipeline.edgeCount })}
                    {' · '}
                    {t('list.version', { version: pipeline.version })}
                    {' · '}
                    <time dateTime={pipeline.updatedAt}>{date.format(new Date(pipeline.updatedAt))}</time>
                  </CardDescription>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

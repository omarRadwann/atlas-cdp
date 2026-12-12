/**
 * WHAT   Route `/segments/:segmentId`: loads one segment and opens it in the builder, with
 *        autosave, a 409 conflict dialog and an unsaved-changes guard.
 * WHY    This is where a saved audience is changed; losing work or overwriting a teammate's
 *        work are the two failures this page must prevent.
 * TOPIC  Route = container: URL params -> query -> store; `useBlocker` + `useBeforeUnload`;
 *        `key` to reset component state when the id changes; permission-aware UI.
 * HOW    The route reads `:segmentId`, fetches the segment, and renders `SegmentEditor` with
 *        `key={id}`, so opening another segment creates a fresh store (no stale undo history).
 *        The store is created once per mount with `useState(() => ...)` (a lazy initialiser).
 *        `useBlocker` stops in-app navigation while there are unsaved changes and shows our
 *        dialog; `useBeforeUnload` asks the browser to warn on reload or tab close.
 *        Viewers (no `segments:write`) get a read-only summary instead of the editor.
 *        The co-pilot (another feature) opens in a Sheet; its panel is `React.lazy`, so its code
 *        loads only when the sheet opens. Accepting replaces the tree as ONE undoable edit.
 * TRADE-OFF  The store is seeded from the query once; later refetches do not overwrite local
 *        edits. Fresh server data comes in only through "take theirs" (explicit).
 * SAY IT "Server state seeds the editor once; after that the editor owns the draft until it saves."
 * SEE    apps/portal/src/features/segments/hooks/useAutosave.ts, apps/portal/src/features/segments/store.ts
 */
import type { Segment } from '@atlas/domain/segments';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Select,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  Skeleton,
  Switch,
  Textarea,
} from '@atlas/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Save, Sparkles, Workflow } from 'lucide-react';
import { Suspense, useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBeforeUnload, useBlocker, useParams } from 'react-router';
import { addToast } from '@/app/store/notifications-slice.ts';
import { useAppDispatch, useHasPermission } from '@/app/store/hooks.ts';
import { CopilotPanelLazy, useCopilotAvailable } from '@/features/copilot/index.ts';
import { newPipelineForSegmentPath } from '@/features/pipelines/index.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { segmentDetailQuery, simulateTeammateEdit } from '../api.ts';
import { AudienceEstimate } from '../components/AudienceEstimate.tsx';
import { ConflictDialog, UnsavedChangesDialog } from '../components/dialogs.tsx';
import { SegmentBuilder } from '../components/SegmentBuilder.tsx';
import { SegmentSummaryPanel } from '../components/SegmentSummaryPanel.tsx';
import { useAudienceEstimate } from '../hooks/useAudienceEstimate.ts';
import { detailsOf, useAutosave } from '../hooks/useAutosave.ts';
import { BuilderContext, useBuilder, useBuilderActions } from '../hooks/useBuilder.ts';
import { useFieldCatalog } from '../hooks/useFieldCatalog.ts';
import { createBuilderStore, selectIsDirty } from '../store.ts';

/** The segment editor page. @example { path: ':segmentId', lazy: () => import('./routes/SegmentEditorRoute.tsx') } */
export function Component() {
  const { t } = useTranslation('segments');
  const { segmentId = '' } = useParams();
  const http = useHttpClient();
  const query = useQuery(segmentDetailQuery(http, segmentId));

  if (query.isPending) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (query.isError) {
    const apiError = toApiError(query.error);
    const notFound = apiError.kind === 'http' && apiError.status === 404;
    return (
      <section className="grid gap-4">
        <BackLink />
        {notFound ? (
          <EmptyState title={t('editor.notFound')} />
        ) : (
          <ErrorState
            title={t('editor.loadError')}
            description={query.error.message}
            onRetry={() => void query.refetch()}
            retryLabel={t('errors.retry', { ns: 'common' })}
          />
        )}
      </section>
    );
  }
  // WHY key: a different id must start a brand-new editor (new store, new history).
  return <SegmentEditor key={query.data.id} segment={query.data} />;
}

function BackLink() {
  const { t } = useTranslation('segments');
  return (
    <Link to="/segments" className="inline-flex w-fit items-center gap-1 text-sm text-primary hover:underline">
      <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
      {t('editor.back')}
    </Link>
  );
}

function SegmentEditor({ segment }: { segment: Segment }) {
  // Lazy initialiser: the store is created once, not on every render.
  const [store] = useState(() =>
    createBuilderStore({ root: segment.root, details: detailsOf(segment), version: segment.version }),
  );
  const canWrite = useHasPermission('segments:write');
  return (
    <BuilderContext value={store}>
      {canWrite ? <EditorBody segment={segment} /> : <ReadOnlyBody segment={segment} />}
    </BuilderContext>
  );
}

function ReadOnlyBody({ segment }: { segment: Segment }) {
  const { t } = useTranslation('segments');
  const fields = useFieldCatalog();
  const estimate = useAudienceEstimate(segment.root, {});
  return (
    <section aria-labelledby="page-title" className="grid gap-4">
      <BackLink />
      <h1 id="page-title" className="text-2xl font-semibold">
        {segment.name}
      </h1>
      <p className="rounded-md border bg-muted p-3 text-sm">{t('editor.readOnly')}</p>
      <FeedPipelineLink segmentName={segment.name} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <SegmentSummaryPanel root={segment.root} fields={fields} readOnly />
        <AudienceEstimate result={estimate} valid />
      </div>
    </section>
  );
}

function EditorBody({ segment }: { segment: Segment }) {
  const { t } = useTranslation('segments');
  const http = useHttpClient();
  const dispatch = useAppDispatch();
  const actions = useBuilderActions();
  const details = useBuilder((s) => s.details);
  const version = useBuilder((s) => s.version);
  const dirty = useBuilder(selectIsDirty);
  const [autosaveOn, setAutosaveOn] = useState(true);
  const { status, save, keepMine, takeTheirs, valid, conflictOpen, resolving } = useAutosave({
    segmentId: segment.id,
    enabled: autosaveOn,
  });
  const ids = { name: useId(), description: useId(), status: useId(), autosave: useId() };

  // --- Unsaved-changes guard -----------------------------------------------------------
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload(
    useCallback(
      (event: BeforeUnloadEvent) => {
        // The browser shows its own generic text; preventDefault is what asks it to.
        if (dirty) event.preventDefault();
      },
      [dirty],
    ),
  );

  const simulate = useMutation({
    mutationFn: () => simulateTeammateEdit(http, segment.id),
    onSuccess: (saved) => {
      dispatch(addToast({ title: t('editor.simulated', { version: saved.version }), tone: 'info' }));
    },
  });

  let statusText: string;
  if (status.kind === 'saving') statusText = t('editor.savingNow');
  else if (status.kind === 'error') statusText = t('editor.saveFailed', { message: status.message });
  else if (dirty && !valid) statusText = t('editor.invalidNotSaved');
  else if (dirty) statusText = t('editor.unsaved');
  else statusText = t('editor.saved');

  return (
    <section aria-labelledby="page-title" className="grid gap-4">
      <BackLink />
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="page-title" className="text-2xl font-semibold">
          {details.name || segment.name}
        </h1>
        <Badge tone="outline">{t('editor.version', { version })}</Badge>
        <p role="status" className="text-sm text-muted-foreground" data-testid="save-status">
          {statusText}
        </p>
        <span className="ms-auto flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2">
            <Switch id={ids.autosave} checked={autosaveOn} onCheckedChange={setAutosaveOn} />
            <Label htmlFor={ids.autosave}>{t('editor.autosave')}</Label>
          </span>
          <FeedPipelineLink segmentName={details.name || segment.name} />
          <CopilotSheet />
          <Button onClick={save} disabled={!dirty || !valid} loading={status.kind === 'saving'}>
            <Save aria-hidden />
            {t('editor.save')}
          </Button>
        </span>
      </div>

      <div className="grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_1fr_12rem]">
        <div className="grid gap-1.5">
          <Label htmlFor={ids.name}>{t('editor.name')}</Label>
          <Input
            id={ids.name}
            value={details.name}
            aria-invalid={details.name.trim().length < 2 || undefined}
            onChange={(event) => {
              actions.setDetails({ ...details, name: event.target.value });
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={ids.description}>{t('editor.descriptionLabel')}</Label>
          <Textarea
            id={ids.description}
            rows={1}
            value={details.description}
            onChange={(event) => {
              actions.setDetails({ ...details, description: event.target.value });
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={ids.status}>{t('editor.statusLabel')}</Label>
          <Select<Segment['status']>
            id={ids.status}
            value={details.status}
            options={[
              { value: 'draft', label: t('status.draft') },
              { value: 'active', label: t('status.active') },
              { value: 'archived', label: t('status.archived') },
            ]}
            onValueChange={(value) => {
              actions.setDetails({ ...details, status: value });
            }}
          />
        </div>
      </div>

      <SegmentBuilder segmentId={segment.id} />

      <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed p-3 text-sm">
        <Button
          variant="outline"
          size="sm"
          loading={simulate.isPending}
          onClick={() => {
            simulate.mutate();
          }}
        >
          {t('editor.simulate')}
        </Button>
        <span className="text-muted-foreground">{t('editor.simulateHelp')}</span>
      </div>

      <ConflictDialog
        open={conflictOpen}
        busy={resolving}
        onKeepMine={() => {
          void keepMine().then((ok) => {
            if (ok) dispatch(addToast({ title: t('editor.keptMine'), tone: 'success' }));
          });
        }}
        onTakeTheirs={() => {
          void takeTheirs().then((ok) => {
            if (ok) dispatch(addToast({ title: t('editor.tookTheirs'), tone: 'info' }));
          });
        }}
      />
      <UnsavedChangesDialog
        open={blocker.state === 'blocked'}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </section>
  );
}

/**
 * Cross-link: start a pipeline that writes into this segment. Shown to roles that may create
 * pipelines; the pipelines feature owns the route, we only use its public path helper.
 * @example <FeedPipelineLink segmentName="Gold fans" />
 */
function FeedPipelineLink({ segmentName }: { readonly segmentName: string }) {
  const { t } = useTranslation('segments');
  const canCreate = useHasPermission('pipelines:write');
  if (!canCreate) return null;
  return (
    <Button asChild variant="outline" className="w-fit">
      <Link to={newPipelineForSegmentPath(segmentName)}>
        <Workflow aria-hidden />
        {t('editor.feedPipeline')}
      </Link>
    </Button>
  );
}

/**
 * The co-pilot in a side sheet. Accept replaces the whole rule tree as one undo step.
 * Shown only when the `copilot` flag is on and the user has `copilot:use`.
 * @example <CopilotSheet />
 */
function CopilotSheet() {
  const { t } = useTranslation('segments');
  const available = useCopilotAvailable();
  const actions = useBuilderActions();
  const root = useBuilder((s) => s.root);
  const dispatch = useAppDispatch();
  const [open, setOpen] = useState(false);
  if (!available) return null;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline">
          <Sparkles aria-hidden />
          {t('editor.copilot.open')}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-[34rem] overflow-y-auto" closeLabel={t('editor.copilot.close')}>
        <SheetTitle className="text-lg font-semibold">{t('editor.copilot.title')}</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">{t('editor.copilot.description')}</SheetDescription>
        {/* WHY Suspense here: the panel chunk downloads the first time the sheet opens. */}
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
          <CopilotPanelLazy
            current={root}
            headingLevel={3}
            acceptLabel={t('editor.copilot.replace')}
            onAccept={(proposed) => {
              // One labelled, undoable step: Undo brings the old rules back.
              actions.edit(t('editor.copilot.undoLabel'), () => proposed);
              dispatch(addToast({ title: t('editor.copilot.replaced'), tone: 'success' }));
              setOpen(false);
            }}
          />
        </Suspense>
      </SheetContent>
    </Sheet>
  );
}

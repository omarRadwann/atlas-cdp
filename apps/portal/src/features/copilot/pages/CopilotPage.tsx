/**
 * WHAT   Route module for /copilot: the co-pilot on its own page. Accepting an answer creates a
 *        draft segment and opens it in the segment builder.
 * WHY    The fastest way from "who do I want to reach?" to a real, editable segment.
 * TOPIC  React Router lazy route modules; a mutation that navigates on success; permission-aware
 *        UI (the co-pilot works for everyone allowed in, saving needs `segments:write`).
 * HOW    The page renders `CopilotPanel` with `current = null` (a brand-new segment), and passes an
 *        `onAccept` that POSTs the draft, refreshes segment lists, shows a toast and navigates
 *        to the new segment through the public `segmentPath` of the segments feature.
 * TRADE-OFF  Saving at once (as a draft) instead of opening an unsaved builder keeps the flow
 *        simple and survives a reload; the cost is a draft the user may later delete.
 * SAY IT "Accept is a mutation: POST, invalidate the list, then navigate to the new resource."
 * SEE    apps/portal/src/features/copilot/components/CopilotPanel.tsx, apps/portal/src/features/copilot/api.ts,
 *        apps/portal/src/features/segments/index.ts (`segmentPath`)
 */
import { apiErrorMessage } from '@atlas/domain/core';
import type { SegmentGroup } from '@atlas/domain/segments';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { addToast } from '@/app/store/notifications-slice.ts';
import { useAppDispatch, useHasPermission } from '@/app/store/hooks.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { segmentPath } from '@/features/segments/index.ts';
import { createDraftSegment, draftFromAnswer } from '../api.ts';
import { CopilotPanel } from '../components/CopilotPanel.tsx';

/** The Co-pilot page. @example { path: 'copilot/*', lazy: () => import('./pages/CopilotPage.tsx') } */
export function Component() {
  const { t } = useTranslation('copilot');
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const canCreate = useHasPermission('segments:write');

  const onAccept = async (root: SegmentGroup, sentence: string) => {
    try {
      const draft = draftFromAnswer(root, t('create.name', { sentence }), t('create.description', { sentence }));
      const segment = await createDraftSegment(http, draft);
      // WHY ['segments']: the segments feature keys all its queries under this root, so its
      // list shows the new draft when the user goes back.
      await queryClient.invalidateQueries({ queryKey: ['segments'] });
      dispatch(addToast({ title: t('create.created'), tone: 'success' }));
      await navigate(segmentPath(segment.id));
    } catch (error) {
      dispatch(addToast({ title: t('create.failed', { message: apiErrorMessage(toApiError(error)) }), tone: 'error' }));
      throw error;
    }
  };

  return (
    <section aria-labelledby="page-title" className="mx-auto grid w-full max-w-3xl gap-4">
      <header className="grid gap-1">
        <h1 id="page-title" className="text-2xl font-semibold">
          {t('title')}
        </h1>
        <p className="text-muted-foreground">{t('page.intro')}</p>
      </header>
      <CopilotPanel
        current={null}
        acceptLabel={t('actions.createDraft')}
        acceptDisabledReason={canCreate ? undefined : t('create.noPermission')}
        onAccept={onAccept}
      />
    </section>
  );
}

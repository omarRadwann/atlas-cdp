/**
 * WHAT   The Study panel: a docked side panel with three tabs (This page, Requests, Interview)
 *        for the page you are on.
 * WHY    Reading long chapters is slow. Short cards next to the live app, plus every API call
 *        as it happens, teach the app while you click through it.
 * TOPIC  Lazy-loaded UI (this file is its own chunk); a non-modal complementary landmark;
 *        route-aware content with `useLocation`; `lang` for mixed-language content; tabs.
 * HOW    - `pageForPath` picks the StudyPage for the router's pathname (no base path).
 *        - The panel is an `<aside>` with an accessible name (a labelled complementary landmark).
 *          On wide screens (>= 1024 px) it sits beside `<main>` and the main area shrinks; on
 *          narrow screens it is a fixed overlay sheet. It never traps focus: the page stays usable.
 *        - Escape inside the panel closes it and returns focus to the header button.
 *        - Study content is English; when the app is in Arabic, content blocks get `lang="en"`
 *          and `dir="ltr"` so screen readers and text direction are right. The panel's own
 *          buttons and labels go through i18n.
 *        - The active tab is saved (panel-state.ts), so it survives navigation and reloads.
 * TRADE-OFF  A docked panel takes 440 px from the page; an overlay would not, but it would hide
 *        the very screen you are studying.
 * SAY IT "The panel is a lazy chunk and a labelled aside, so it costs nothing until opened and
 *        screen readers can jump to it."
 * SEE    apps/portal/src/shell/AppLayout.tsx, apps/portal/src/study/LazyStudyPanel.tsx,
 *        apps/portal/src/study/match-route.ts
 */
import { IconButton, Tabs, TabsContent, TabsList, TabsTrigger } from '@atlas/ui';
import { BookOpen, X } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useAppSelector } from '@/app/store/hooks.ts';
import { buildRouteIndex, pageForPath } from '../match-route.ts';
import { STUDY_TABS, STUDY_TOGGLE_ID, useStudyPanel, type StudyTab } from '../panel-state.ts';
import { studyPages } from '../study-content.ts';
import { InterviewTab } from './InterviewTab.tsx';
import { PageSections } from './PageSections.tsx';
import { RequestsTab } from './RequestsTab.tsx';

/** Built once: the pages do not change while the app runs. */
const routeIndex = buildRouteIndex(studyPages);

function isTab(value: string): value is StudyTab {
  return (STUDY_TABS as readonly string[]).includes(value);
}

export interface StudyPanelProps {
  onClose: () => void;
  /** Move focus into the panel on mount (true when the user just opened it). */
  focusOnOpen?: boolean;
}

/**
 * The docked Study panel (default export, loaded with React.lazy).
 * @example <StudyPanel onClose={() => setOpen(false)} focusOnOpen />
 */
export default function StudyPanel({ onClose, focusOnOpen = false }: StudyPanelProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { tab, setTab } = useStudyPanel();
  const role = useAppSelector((state) => state.session.user?.role);
  const language = useAppSelector((state) => state.preferences.language);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const page = pageForPath(routeIndex, pathname);
  const contentLang = language === 'en' ? undefined : { lang: 'en', dir: 'ltr' as const };

  useEffect(() => {
    if (focusOnOpen) headingRef.current?.focus();
  }, [focusOnOpen]);

  const close = () => {
    onClose();
    // WHY: the focused element is about to disappear; send focus somewhere sensible.
    document.getElementById(STUDY_TOGGLE_ID)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  };

  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape to close is a keyboard convenience; the close button is the main way.
    <aside
      id="study-panel"
      aria-label={t('study.panelLabel')}
      onKeyDown={onKeyDown}
      className="fixed inset-x-0 top-14 bottom-0 z-(--z-sticky) flex flex-col border-s bg-surface text-surface-foreground shadow-lg sm:start-auto sm:w-[440px] lg:sticky lg:inset-auto lg:top-14 lg:z-auto lg:h-[calc(100dvh-3.5rem)] lg:shrink-0 lg:shadow-none print:hidden"
    >
      <div className="flex items-start gap-2 border-b p-3">
        <div className="grid min-w-0 flex-1 gap-0.5">
          <h2 ref={headingRef} tabIndex={-1} className="truncate text-base font-semibold outline-none" {...contentLang}>
            {page ? page.title : t('study.panelLabel')}
          </h2>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {page ? <span>{t('study.chapter', { n: page.chapter })}</span> : null}
            <Link
              to="/study"
              className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
            >
              <BookOpen aria-hidden className="size-3" />
              {t('study.fullGuide')}
            </Link>
          </p>
        </div>
        <IconButton label={t('study.close')} icon={<X />} size="sm" onClick={close} />
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (isTab(value)) setTab(value);
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList aria-label={t('study.tabs.label')} className="mx-3 mt-2 self-start">
          <TabsTrigger value="page">{t('study.tabs.page')}</TabsTrigger>
          <TabsTrigger value="requests">{t('study.tabs.requests')}</TabsTrigger>
          <TabsTrigger value="interview">{t('study.tabs.interview')}</TabsTrigger>
        </TabsList>
        <TabsContent value="page" className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
          {page ? (
            <div className="grid gap-2" {...contentLang}>
              <p className="text-sm text-muted-foreground">{page.summary}</p>
              <PageSections key={page.id} page={page} mode="panel" role={role} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('study.noContent')}</p>
          )}
        </TabsContent>
        <TabsContent value="requests" className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
          <RequestsTab page={page} pages={studyPages} pathname={pathname} />
        </TabsContent>
        <TabsContent value="interview" className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
          <InterviewTab key={page?.id ?? 'none'} page={page} pages={studyPages} />
        </TabsContent>
      </Tabs>
    </aside>
  );
}

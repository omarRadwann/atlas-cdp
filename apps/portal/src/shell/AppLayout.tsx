/**
 * WHAT   The signed-in shell: header, side navigation, page outlet, toasts, palette and dev panel.
 * WHY    Every product page shares this frame, so routing only swaps the middle.
 * TOPIC  Layout routes (`<Outlet />`); landmarks and a skip link; effect lifecycles.
 * HOW    - A "Skip to content" link lets keyboard users jump past the nav.
 *        - Landmarks: header (banner), nav, main. `main` is focusable for the skip link.
 *        - The live connection opens when the shell mounts and closes when it unmounts
 *          (sign-out), via an effect with cleanup.
 *        - On small screens the nav moves into a Sheet.
 *        - The brand colour picker shows only while the `brand-theming` feature flag is on.
 *        - The Study panel (study/) docks on the inline-end side, beside `main`, so the page
 *          shrinks instead of being covered. Its code is lazy; only the toggle is on first load.
 *          Shortcut: Alt+Shift+S. The open state is saved in localStorage.
 *        - When printing (the /study guide), the header, nav and panel are hidden (`print:hidden`).
 * SEE    apps/portal/src/app/router.tsx, apps/portal/src/shell/Sidebar.tsx
 * TRADE-OFF  One layout for all pages is simple; pages that need a different frame need another layout route.
 * SAY IT "A layout route owns the frame; pages only fill the Outlet."
 */
import { Button, IconButton, Kbd, Sheet, SheetContent, SheetTitle, Toaster } from '@atlas/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Command as CommandIcon, LogOut, Menu, Settings2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector, useFlag } from '@/app/store/hooks.ts';
import { dismissToast } from '@/app/store/notifications-slice.ts';
import { signOut } from '@/app/store/session-slice.ts';
import { useRealtimeClient } from '@/shared/api/clients-context.ts';
import { LazyStudyPanel } from '@/study/LazyStudyPanel.tsx';
import { useStudyPanel, useStudyShortcut } from '@/study/panel-state.ts';
import { StudyToggleButton } from '@/study/StudyToggleButton.tsx';
import { CommandPalette } from './CommandPalette.tsx';
import { ConnectionStatus } from './ConnectionStatus.tsx';
import { DevPanel } from './DevPanel.tsx';
import { MockBadge } from './MockBadge.tsx';
import { PendingBar } from './PendingBar.tsx';
import { ProductSwitcher } from './ProductSwitcher.tsx';
import { BrandColorPicker, LanguageSwitcher, RoleSwitcher, ThemeMenu } from './SettingsMenus.tsx';
import { Sidebar } from './Sidebar.tsx';

/** The application frame around every signed-in page. @example { Component: AppLayout, children } */
export function AppLayout() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const realtime = useRealtimeClient();
  const toasts = useAppSelector((state) => state.notifications.toasts);
  const user = useAppSelector((state) => state.session.user);
  const brandTheming = useFlag('brand-theming');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const study = useStudyPanel();
  // Focus moves into the panel only when the user opens it, not when a reload restores it open.
  const [studyFocus, setStudyFocus] = useState(false);
  const { open: studyOpen, setOpen: setStudyOpen } = study;
  const toggleStudy = useCallback(() => {
    setStudyFocus(!studyOpen);
    setStudyOpen(!studyOpen);
  }, [studyOpen, setStudyOpen]);
  useStudyShortcut(toggleStudy);

  useEffect(() => {
    realtime.connect();
    return () => {
      realtime.disconnect();
    };
  }, [realtime]);

  // WHY useCallback: CommandPalette's key listener effect depends on this function.
  const openDevPanel = useCallback(() => {
    setDevOpen(true);
  }, []);

  const onSignOut = () => {
    void dispatch(signOut());
    queryClient.clear();
    void navigate('/sign-in');
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only print:hidden focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-(--z-toast) focus:rounded-md focus:bg-surface focus:p-2"
      >
        {t('shell.skipToContent')}
      </a>
      <PendingBar />
      <header className="sticky top-0 z-(--z-sticky) flex h-14 items-center gap-2 border-b bg-surface/95 px-3 backdrop-blur print:hidden">
        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          <IconButton
            label={t('shell.openMenu')}
            icon={<Menu />}
            className="md:hidden"
            onClick={() => setNavOpen(true)}
          />
          <SheetContent side="start" closeLabel={t('toast.dismiss')}>
            <SheetTitle className="font-semibold">{t('app.name')}</SheetTitle>
            <Sidebar onNavigate={() => setNavOpen(false)} />
          </SheetContent>
        </Sheet>
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-6" />
          <span className="hidden sm:inline">{t('app.name')}</span>
        </Link>
        <ProductSwitcher />
        <Button
          variant="outline"
          size="sm"
          className="ms-2 hidden text-muted-foreground lg:inline-flex"
          onClick={() => setPaletteOpen(true)}
        >
          <CommandIcon aria-hidden />
          {t('shell.commandPalette')}
          <Kbd>Ctrl K</Kbd>
        </Button>
        <div className="ms-auto flex items-center gap-1">
          <StudyToggleButton open={study.open} onToggle={toggleStudy} />
          <ConnectionStatus />
          <LanguageSwitcher />
          <ThemeMenu />
          {/* Feature flag: the picker exists only while `brand-theming` is on. */}
          {brandTheming ? <BrandColorPicker /> : null}
          <IconButton label={t('shell.devPanel')} icon={<Settings2 />} onClick={openDevPanel} />
          <RoleSwitcher />
          <IconButton label={t('shell.signOut')} icon={<LogOut />} mirrorInRtl onClick={onSignOut} />
        </div>
      </header>
      <div className="flex">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 flex-col justify-between overflow-y-auto border-e p-3 md:flex print:hidden">
          <Sidebar />
          <div className="grid gap-2 pt-4">
            {user ? <p className="px-3 text-xs text-muted-foreground">{user.name}</p> : null}
            <MockBadge />
          </div>
        </aside>
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-4 outline-none md:p-6">
          <div className="mb-4 md:hidden print:hidden">
            <MockBadge />
          </div>
          <Outlet />
        </main>
        {study.open ? <LazyStudyPanel onClose={() => study.setOpen(false)} focusOnOpen={studyFocus} /> : null}
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onOpenDevPanel={openDevPanel} />
      <DevPanel open={devOpen} onOpenChange={setDevOpen} />
      <Toaster
        toasts={toasts}
        onDismiss={(id) => dispatch(dismissToast(id))}
        closeLabel={t('toast.dismiss')}
        label={t('toast.region')}
      />
    </div>
  );
}

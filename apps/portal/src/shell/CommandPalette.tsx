/**
 * WHAT   The command palette (Ctrl+K / Cmd+K): jump to a product or run an action.
 * WHY    Power users move faster with the keyboard; it also shows the cmdk library and a
 *        global keyboard shortcut done right.
 * TOPIC  Global keyboard shortcuts with effect cleanup; cmdk; dialogs.
 * HOW    A window `keydown` listener toggles the dialog; the cleanup removes it on unmount
 *        (PITFALL: forgetting cleanup adds a second listener after every remount, e.g. in Strict Mode).
 *        Items come from the visible features, so the palette respects permissions too.
 *        `open` can be controlled by the parent (the header button opens it as well).
 * SEE    packages/ui/src/components/command.tsx
 * TRADE-OFF  A global shortcut can clash with browser or OS shortcuts; Ctrl+K is a common convention.
 * SAY IT "Global listeners belong in an effect with a cleanup, or they pile up."
 */
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  Dialog,
  DialogContent,
  DialogTitle,
  VisuallyHidden,
} from '@atlas/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Languages, LogOut, Moon, Settings2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks.ts';
import { setLanguage, setTheme } from '@/app/store/preferences-slice.ts';
import { signOut } from '@/app/store/session-slice.ts';
import { useVisibleFeatures } from './use-visible-features.ts';

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenDevPanel: () => void;
}

/** The Ctrl+K command palette. @example <CommandPalette open={open} onOpenChange={setOpen} onOpenDevPanel={...} /> */
export function CommandPalette({ open, onOpenChange, onOpenDevPanel }: CommandPaletteProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const visible = useVisibleFeatures();
  const { theme, language } = useAppSelector((state) => state.preferences);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange]);

  const run = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0" closeLabel={t('toast.dismiss')}>
        <VisuallyHidden>
          <DialogTitle>{t('shell.commandPalette')}</DialogTitle>
        </VisuallyHidden>
        <Command label={t('shell.commandPalette')}>
          <CommandInput placeholder={t('command.placeholder')} />
          <CommandList>
            <CommandEmpty>{t('command.empty')}</CommandEmpty>
            <CommandGroup heading={t('command.navigation')}>
              {visible.map((feature) => (
                <CommandItem
                  key={feature.id}
                  value={t(feature.titleKey)}
                  onSelect={() => run(() => void navigate(feature.path))}
                >
                  <feature.icon aria-hidden />
                  {t(feature.titleKey)}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={t('command.actions')}>
              <CommandItem onSelect={() => run(() => dispatch(setTheme(theme === 'dark' ? 'light' : 'dark')))}>
                <Moon aria-hidden />
                {t('command.toggleTheme')}
              </CommandItem>
              <CommandItem onSelect={() => run(() => dispatch(setLanguage(language === 'en' ? 'ar' : 'en')))}>
                <Languages aria-hidden />
                {t('command.switchLanguage')}
              </CommandItem>
              <CommandItem onSelect={() => run(onOpenDevPanel)}>
                <Settings2 aria-hidden />
                {t('command.openDevPanel')}
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  run(() => {
                    void dispatch(signOut());
                    queryClient.clear();
                    void navigate('/sign-in');
                  })
                }
              >
                <LogOut aria-hidden />
                {t('command.signOut')}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

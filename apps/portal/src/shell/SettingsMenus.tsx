/**
 * WHAT   Header controls: theme and density menu, language switcher, brand colour picker, role switcher.
 * WHY    The acceptance checks ask to switch role, language (with RTL), theme and brand live.
 * TOPIC  Redux actions from UI; RTL switch; cache reset on identity change.
 * HOW    Each control dispatches a preferences action; ThemeSync applies it to <html>.
 *        Switching role signs in again and CLEARS the query cache: data fetched for one role
 *        (for example unmasked emails) must never be shown to another.
 * SAY IT "When the user identity changes, clear the server-state cache."
 * SEE    apps/portal/src/app/theme/ThemeSync.tsx, apps/portal/src/app/store/preferences-slice.ts
 * TRADE-OFF  Clearing the whole cache is blunt; per-user query keys would also work but are easy to forget.
 */
import { ROLES, type Role } from '@atlas/domain';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
} from '@atlas/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Languages, Monitor, Moon, Palette, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks.ts';
import { PreferencesSchema, setBrandColor, setDensity, setLanguage, setTheme } from '@/app/store/preferences-slice.ts';
import { signIn } from '@/app/store/session-slice.ts';

const THEME_ICON = { light: Sun, dark: Moon, system: Monitor } as const;

/** Theme + density menu. @example <ThemeMenu /> */
export function ThemeMenu() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { theme, density } = useAppSelector((state) => state.preferences);
  const Icon = THEME_ICON[theme];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('shell.theme')}>
          <Icon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t('shell.theme')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(v) => {
            const parsed = PreferencesSchema.shape.theme.safeParse(v);
            if (parsed.success) dispatch(setTheme(parsed.data));
          }}
        >
          {(['light', 'dark', 'system'] as const).map((choice) => (
            <DropdownMenuRadioItem key={choice} value={choice}>
              {t(`theme.${choice}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        {/* PITFALL: hard-coded English here stayed English in Arabic. Every visible word goes through t(). */}
        <DropdownMenuLabel>{t('density.label')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={density}
          onValueChange={(v) => dispatch(setDensity(v === 'compact' ? 'compact' : 'comfortable'))}
        >
          <DropdownMenuRadioItem value="comfortable">{t('density.comfortable')}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="compact">{t('density.compact')}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** English / Arabic switch (flips the layout direction). @example <LanguageSwitcher /> */
export function LanguageSwitcher() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const language = useAppSelector((state) => state.preferences.language);
  const next = language === 'en' ? 'ar' : 'en';
  return (
    <Button variant="ghost" size="sm" onClick={() => dispatch(setLanguage(next))}>
      {/* WHY sr-only text, not aria-label: the name must contain the visible word (WCAG 2.5.3).
          lang sits on the visible word only, so each part is read in its own language. */}
      <Languages aria-hidden />
      <span className="sr-only">{t('shell.language')}: </span>
      <span lang={next}>{next === 'ar' ? 'العربية' : 'English'}</span>
    </Button>
  );
}

const SWATCHES = ['#4f46e5', '#0f766e', '#be123c', '#b45309', '#7c3aed', '#0369a1'];

/** White-label brand colour picker. @example <BrandColorPicker /> */
export function BrandColorPicker() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const brandColor = useAppSelector((state) => state.preferences.brandColor);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('shell.brandColor')}>
          <Palette aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-60 gap-3">
        <Label htmlFor="brand-color">{t('shell.brandColor')}</Label>
        <div className="flex flex-wrap gap-2">
          {SWATCHES.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={brandColor === color}
              className="size-7 rounded-full border-2 border-background ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-foreground"
              style={{ backgroundColor: color }}
              onClick={() => dispatch(setBrandColor(color))}
            />
          ))}
        </div>
        <Input
          id="brand-color"
          type="color"
          className="h-9 p-1"
          value={brandColor}
          onChange={(e) => dispatch(setBrandColor(e.target.value))}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Switch role (signs in again and clears cached server data). @example <RoleSwitcher /> */
export function RoleSwitcher() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const role = useAppSelector((state) => state.session.user?.role);
  return (
    <Select<Role>
      aria-label={t('shell.role')}
      className="h-8 w-32"
      value={role}
      options={ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) }))}
      onValueChange={(next) => {
        void dispatch(signIn(next)).then(() => {
          queryClient.clear();
        });
      }}
    />
  );
}

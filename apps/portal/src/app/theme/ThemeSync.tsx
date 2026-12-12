/**
 * WHAT   Applies preferences to the document: dark class, `lang` and `dir`, brand colour, density.
 * WHY    Theme and direction live on <html>, outside React's tree. One small component keeps
 *        the DOM in sync with the Redux preferences.
 * TOPIC  Effects that sync React state to an external system; RTL; `prefers-color-scheme`.
 * HOW    Effects run after render and write to `document.documentElement`.
 *        'system' theme follows the OS and listens for changes with matchMedia (cleanup removes
 *        the listener). Changing language also tells i18next, which re-renders translated text.
 *        Renders nothing.
 * TRADE-OFF  A first paint in the wrong theme is possible before the effect runs; an inline
 *        script in index.html could avoid that flash.
 * SAY IT "Effects are for syncing with systems outside React, like the <html> element."
 * SEE    apps/portal/src/app/store/preferences-slice.ts, learn/react-internals/refs-and-effect-cleanup
 */
import { applyBrandColor } from '@atlas/ui';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../store/hooks.ts';

/** Keeps <html> in sync with the preferences. @example <ThemeSync /> */
export function ThemeSync() {
  const { theme, language, brandColor, density } = useAppSelector((state) => state.preferences);
  const { i18n } = useTranslation();

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches));
    };
    apply();
    if (theme !== 'system') return undefined;
    media.addEventListener('change', apply);
    return () => {
      media.removeEventListener('change', apply);
    };
  }, [theme]);

  useEffect(() => {
    void i18n.changeLanguage(language);
    document.documentElement.lang = language;
    document.documentElement.dir = i18n.dir(language);
  }, [language, i18n]);

  useEffect(() => {
    applyBrandColor(brandColor);
  }, [brandColor]);

  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);

  return null;
}

/**
 * WHAT   Creates the i18next instance with English and Arabic, and loads every feature's
 *        translations as its own namespace.
 * WHY    Arabic is a real requirement (right-to-left). Features must ship their own texts
 *        without editing a shared translation file.
 * TOPIC  i18next namespaces; Vite `import.meta.glob` for self-registration; RTL.
 * HOW    The shell's texts are the `common` namespace. Each `features/<name>/locales/<lng>.json`
 *        becomes namespace `<name>`, found by glob at build time.
 *        `initAsync: false` makes init synchronous (resources are bundled), so the first render
 *        already has texts. `i18n.dir(lng)` gives 'rtl' for Arabic; ThemeSync sets <html dir>.
 * TRADE-OFF  All texts ship in the main bundle (small here). Big apps lazy-load namespaces per route.
 * SAY IT "Each feature owns a translation namespace, found by file convention."
 * SEE    apps/portal/src/app/theme/ThemeSync.tsx, learn/design-system/rtl
 */
import i18next, { type i18n as I18n, type Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import arCommon from './locales/ar.json';
import enCommon from './locales/en.json';

export const LANGUAGES = ['en', 'ar'] as const;
export type AppLanguage = (typeof LANGUAGES)[number];

const featureLocales = import.meta.glob<{ default: Record<string, unknown> }>('../../features/*/locales/*.json', {
  eager: true,
});

/** Builds the resource map: { en: { common, customers, ... }, ar: { ... } }. @example buildResources() */
export function buildResources(): Resource {
  const resources: Resource = { en: { common: enCommon }, ar: { common: arCommon } };
  for (const [path, mod] of Object.entries(featureLocales)) {
    const match = /features\/([^/]+)\/locales\/([^/]+)\.json$/.exec(path);
    if (!match) continue;
    const [, namespace, language] = match;
    if (!namespace || !language) continue;
    const bundle = resources[language];
    if (bundle) bundle[namespace] = mod.default;
  }
  return resources;
}

/**
 * Creates and initialises a new i18next instance (a new one per app and per test).
 * @example
 * const i18n = createI18n('ar'); i18n.dir(); // 'rtl'
 */
export function createI18n(language: AppLanguage): I18n {
  const resources = buildResources();
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    lng: language,
    fallbackLng: 'en',
    supportedLngs: [...LANGUAGES],
    ns: Object.keys(resources.en ?? {}),
    defaultNS: 'common',
    resources,
    initAsync: false,
    interpolation: { escapeValue: false }, // React already escapes output.
    react: { useSuspense: false },
  });
  return instance;
}

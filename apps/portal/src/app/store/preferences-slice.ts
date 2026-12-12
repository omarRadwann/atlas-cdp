/**
 * WHAT   Redux slice for user preferences: theme, language, density and brand colour.
 * WHY    These change the whole layout and must survive a reload.
 * TOPIC  Redux Toolkit; persisted state; zod for data read from storage.
 * HOW    `loadPreferences()` reads localStorage and validates it with zod (storage is
 *        untrusted: an old version or a manual edit could break the app). Saving is done by
 *        a listener (see listeners.ts), so reducers stay pure.
 * SAY IT "Persisted state is input like any other: validate it when you read it back."
 *        The brand colour is applied only while the `brand-theming` flag is on
 *        (`selectEffectiveBrandColor`); the saved choice is kept either way.
 * SEE    apps/portal/src/app/theme/ThemeSync.tsx
 * TRADE-OFF  Saving the whole slice on every change is simple; for large state you would debounce or save only changed keys.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { DEFAULT_BRAND_COLOR, isHexColor } from '@atlas/ui';
import { z } from 'zod';
import { selectFlagEnabled } from './flags-slice.ts';
import type { RootState } from './store.ts';

export const PREFERENCES_STORAGE_KEY = 'atlas.preferences';

export const PreferencesSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']),
  language: z.enum(['en', 'ar']),
  density: z.enum(['comfortable', 'compact']),
  brandColor: z.string().refine(isHexColor),
});
export type Preferences = z.infer<typeof PreferencesSchema>;
export type Language = Preferences['language'];
export type ThemeChoice = Preferences['theme'];

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  language: 'en',
  density: 'comfortable',
  brandColor: DEFAULT_BRAND_COLOR,
};

/** Reads saved preferences, falling back to defaults. @example loadPreferences(localStorage) */
export function loadPreferences(storage: Pick<Storage, 'getItem'> | undefined): Preferences {
  try {
    const raw = storage?.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = PreferencesSchema.safeParse({ ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as object) });
    return parsed.success ? parsed.data : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/** The preferences slice. @example dispatch(setTheme('dark')) */
export const preferencesSlice = createSlice({
  name: 'preferences',
  initialState: DEFAULT_PREFERENCES,
  reducers: {
    setTheme: (state, action: PayloadAction<ThemeChoice>) => {
      state.theme = action.payload;
    },
    setLanguage: (state, action: PayloadAction<Language>) => {
      state.language = action.payload;
    },
    setDensity: (state, action: PayloadAction<Preferences['density']>) => {
      state.density = action.payload;
    },
    setBrandColor: (state, action: PayloadAction<string>) => {
      if (isHexColor(action.payload)) state.brandColor = action.payload;
    },
    resetPreferences: () => DEFAULT_PREFERENCES,
  },
});

export const { setTheme, setLanguage, setDensity, setBrandColor, resetPreferences } = preferencesSlice.actions;
/** All preferences. @example useAppSelector(selectPreferences) */
export const selectPreferences = (state: RootState) => state.preferences;

/**
 * The brand colour to APPLY: the saved one only while the `brand-theming` flag is on, else the default.
 * @example const color = useAppSelector(selectEffectiveBrandColor); applyBrandColor(color);
 * WHY derived, not stored: the saved choice and the flag are two facts. Turning the flag off must
 * not erase the user's choice (it comes back when the flag is on again), so we compute the
 * result instead of copying it into state. Until the flags have loaded the flag reads as off,
 * so a switched-off brand colour never flashes on screen.
 */
export const selectEffectiveBrandColor = (state: RootState): string =>
  selectFlagEnabled(state, 'brand-theming') ? state.preferences.brandColor : DEFAULT_BRAND_COLOR;

/**
 * WHAT   The mock server's run-time settings: latency, error injection, event rate, drop rate.
 * WHY    To teach loading, error and real-time states, the reader must be able to make the
 *        network slow or broken on purpose. The dev panel changes these through the API.
 * TOPIC  Chaos testing; simulated network conditions.
 * HOW    A plain module-level object, validated with zod, saved to localStorage when it exists
 *        (browser) so settings survive a reload. Listeners are told about changes (the
 *        WebSocket simulator restarts its timer when the rate changes).
 * TRADE-OFF  Module state is global; tests call `resetSettings` between cases.
 * SAY IT "We inject latency and failures in the mock layer, so every UI state can be shown on demand."
 * SEE    packages/mock-server/src/dev/handlers.ts, apps/portal/src/shell/DevPanel.tsx
 */
import { DEFAULT_DEV_SETTINGS, DevSettingsSchema, type DevSettings } from '@atlas/domain';

/** The schema lives in the domain package so the app can use it without importing mock code. */
export const MockSettingsSchema = DevSettingsSchema;
export type MockSettings = DevSettings;
export const DEFAULT_SETTINGS: MockSettings = DEFAULT_DEV_SETTINGS;

/**
 * localStorage in a browser, undefined in Node.
 * WHY: Node 26 has an experimental global localStorage that warns when touched; tests do not need it.
 */
function browserStorage(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

const STORAGE_KEY = 'atlas.mock-settings';
let current: MockSettings = load();
const listeners = new Set<(s: MockSettings) => void>();

function load(): MockSettings {
  try {
    const raw = browserStorage()?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = MockSettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as object) });
      if (parsed.success) return parsed.data;
    }
  } catch {
    // Storage can be blocked (private mode). Defaults are fine.
  }
  return DEFAULT_SETTINGS;
}

/** The current settings. @example getSettings().eventRate */
export function getSettings(): MockSettings {
  return current;
}

/**
 * Merges and validates a change, saves it and tells listeners.
 * @example updateSettings({ latencyMinMs: 0, latencyMaxMs: 0 })
 */
export function updateSettings(patch: Partial<MockSettings>): MockSettings {
  const next = MockSettingsSchema.parse({ ...current, ...patch });
  if (next.latencyMaxMs < next.latencyMinMs) next.latencyMaxMs = next.latencyMinMs;
  current = next;
  try {
    browserStorage()?.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors.
  }
  for (const listener of listeners) listener(current);
  return current;
}

/** Back to defaults (used by tests). @example resetSettings({ latencyMinMs: 0, latencyMaxMs: 0 }) */
export function resetSettings(overrides: Partial<MockSettings> = {}): void {
  current = { ...DEFAULT_SETTINGS, ...overrides };
  for (const listener of listeners) listener(current);
}

/** Calls `listener` on every change; returns an unsubscribe function. @example onSettingsChange(restart) */
export function onSettingsChange(listener: (s: MockSettings) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

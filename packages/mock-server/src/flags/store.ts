/**
 * WHAT   The mock server's feature flag values, kept in memory and in localStorage.
 * WHY    The flags API must remember a PATCH, even across a page reload.
 * TOPIC  Feature flags; server-side state in a mock.
 * HOW    Defaults below; overrides saved under one storage key.
 * SEE    packages/mock-server/src/flags/handlers.ts
 * TRADE-OFF  localStorage is per browser, so flags are not shared between visitors (fine for a demo).
 * SAY IT "Mock state survives a reload because it is saved in localStorage."
 */
import type { FeatureFlag, FlagKey } from '@atlas/domain';

const DEFAULT_FLAGS: readonly FeatureFlag[] = [
  { key: 'copilot', enabled: true, description: 'Natural-language segment co-pilot (local parser).' },
  { key: 'identity-canvas', enabled: true, description: 'Canvas renderer for the 5,000-node identity sample.' },
  { key: 'pipeline-run', enabled: true, description: 'Simulated pipeline runs with live progress.' },
  { key: 'segment-wizard', enabled: true, description: 'Multi-step "Create segment" wizard.' },
  { key: 'brand-theming', enabled: true, description: 'White-label brand colour picker.' },
];

/**
 * localStorage in a browser, undefined in Node.
 * WHY: Node 26 has an experimental global localStorage that warns when touched; tests do not need it.
 */
function browserStorage(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

const STORAGE_KEY = 'atlas.mock-flags';
let overrides: Partial<Record<FlagKey, boolean>> = loadOverrides();

function loadOverrides(): Partial<Record<FlagKey, boolean>> {
  try {
    const raw = browserStorage()?.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        const result: Partial<Record<FlagKey, boolean>> = {};
        for (const flag of DEFAULT_FLAGS) {
          const value: unknown = (parsed as Record<string, unknown>)[flag.key];
          if (typeof value === 'boolean') result[flag.key] = value;
        }
        return result;
      }
    }
  } catch {
    // Ignore broken storage.
  }
  return {};
}

/** All flags with current values. @example listFlags() */
export function listFlags(): FeatureFlag[] {
  return DEFAULT_FLAGS.map((flag) => ({ ...flag, enabled: overrides[flag.key] ?? flag.enabled }));
}

/** Changes one flag and returns it. @example setFlag('copilot', false) */
export function setFlag(key: FlagKey, enabled: boolean): FeatureFlag | null {
  const base = DEFAULT_FLAGS.find((flag) => flag.key === key);
  if (!base) return null;
  overrides = { ...overrides, [key]: enabled };
  try {
    browserStorage()?.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore storage errors.
  }
  return { ...base, enabled };
}

/** Back to defaults (tests). @example resetFlags() */
export function resetFlags(): void {
  overrides = {};
}

/**
 * WHAT   `useVisibleFeatures`: the features the current user may see (permission + flag).
 * WHY    Navigation, home cards, the product switcher and the command palette all need the same list.
 * TOPIC  Derived state: computed from the store, never stored.
 * HOW    Reads permissions and flags with narrow selectors and filters the manifest list with
 *        `useMemo` (the inputs are stable references from the store).
 * SAY IT "Never store what you can compute: the visible nav is derived from permissions and flags."
 * SEE    apps/portal/src/app/features/registry.ts
 * TRADE-OFF  Filtering on every change is cheap for 7 features; a large catalogue would need a memoised selector.
 */
import { hasPermission } from '@atlas/domain';
import { useMemo } from 'react';
import { features } from '@/app/features/registry.ts';
import { useAppSelector } from '@/app/store/hooks.ts';
import type { FeatureManifest } from '@/shared/feature/manifest.ts';

/** Features visible to the signed-in user. @example const items = useVisibleFeatures(); */
export function useVisibleFeatures(): FeatureManifest[] {
  const permissions = useAppSelector((state) => state.session.permissions);
  const flags = useAppSelector((state) => state.flags.items);
  return useMemo(
    () =>
      features.filter(
        (f) =>
          hasPermission(permissions, f.requiredPermission) &&
          (f.flag === undefined || flags.some((flag) => flag.key === f.flag && flag.enabled)),
      ),
    [permissions, flags],
  );
}

/**
 * WHAT   `FeatureManifest`: what every feature folder exports from its `index.ts`.
 * WHY    The shell builds navigation, routes, guards and the command palette from these
 *        manifests. A new feature plugs in without editing any shared file.
 * TOPIC  Open/closed principle; plugin registry; `satisfies`.
 * HOW    A manifest says: id, translation keys, icon, required permission, optional flag,
 *        routes (lazy) and position in the nav. `defineFeature` checks the shape and keeps
 *        literal types. `app/features/registry.ts` finds all manifests with `import.meta.glob`.
 *        `path` is the nav target; `routes` are mounted at the root, under a guard that checks
 *        the permission and the flag.
 * TRADE-OFF  A convention ("export `feature` from index.ts") instead of explicit wiring.
 * SAY IT "Features register themselves with a manifest, so the shell is open for extension but closed for edits."
 * SEE    apps/portal/src/app/features/registry.ts, learn/solid/open-closed
 */
import type { FlagKey, Permission } from '@atlas/domain';
import type { LucideIcon } from 'lucide-react';
import type { RouteObject } from 'react-router';

export interface FeatureManifest {
  /** Must equal the folder name; also the i18n namespace. */
  readonly id: string;
  /** i18n key for the nav label, e.g. 'customers:title'. */
  readonly titleKey: string;
  /** i18n key for the one-line description on the home page. */
  readonly descriptionKey: string;
  readonly icon: LucideIcon;
  /** Route path the nav links to, e.g. '/customers'. */
  readonly path: string;
  readonly requiredPermission: Permission;
  readonly flag?: FlagKey;
  /** Lower comes first in the navigation. */
  readonly navOrder: number;
  /** Routes, mounted at the app root under the permission and flag guards. Use `lazy`. */
  readonly routes: RouteObject[];
}

/**
 * Identity helper that type-checks a manifest.
 * @example
 * export const feature = defineFeature({ id: 'customers', ... });
 */
export function defineFeature(manifest: FeatureManifest): FeatureManifest {
  return manifest;
}

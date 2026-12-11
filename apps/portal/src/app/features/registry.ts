/**
 * WHAT   Discovers every feature manifest (`features/<name>/index.ts`) at build time.
 * WHY    The shell must know all features for nav and routes, but must not import each one
 *        by name, or every new feature would edit this file.
 * TOPIC  Open/closed principle; `import.meta.glob`; run-time validation of conventions.
 * HOW    `import.meta.glob('../../features/*\/index.ts', { eager: true })` imports the small
 *        manifest files (not the pages: pages are lazy inside each manifest).
 *        We check that each manifest's id matches its folder, and that ids and paths are unique.
 * TRADE-OFF  Eager import of manifests puts them in the main bundle; they are tiny by design.
 * SAY IT "The registry is a glob, so adding a feature folder is the whole registration."
 * SEE    apps/portal/src/shared/feature/manifest.ts
 */
import type { FeatureManifest } from '@/shared/feature/manifest.ts';

interface FeatureModule {
  readonly feature?: FeatureManifest;
}

const modules = import.meta.glob<FeatureModule>('../../features/*/index.ts', { eager: true });

/**
 * Validates and sorts manifests (exported for tests).
 * @example collectFeatures(modules)
 */
export function collectFeatures(found: Record<string, FeatureModule>): FeatureManifest[] {
  const features: FeatureManifest[] = [];
  const ids = new Set<string>();
  const paths = new Set<string>();
  for (const [file, mod] of Object.entries(found)) {
    const folder = /features\/([^/]+)\/index\.ts$/.exec(file)?.[1];
    const manifest = mod.feature;
    if (!manifest) throw new Error(`${file} must export "feature" (a FeatureManifest)`);
    if (manifest.id !== folder)
      throw new Error(`Feature id "${manifest.id}" must match its folder "${String(folder)}"`);
    if (ids.has(manifest.id) || paths.has(manifest.path))
      throw new Error(`Duplicate feature id or path: ${manifest.id}`);
    ids.add(manifest.id);
    paths.add(manifest.path);
    features.push(manifest);
  }
  return features.sort((a, b) => a.navOrder - b.navOrder);
}

/** Every feature, in navigation order. */
export const features: readonly FeatureManifest[] = collectFeatures(modules);

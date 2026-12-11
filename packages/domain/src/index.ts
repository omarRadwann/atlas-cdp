/**
 * WHAT   The package root: re-exports the Stage 1 modules of `@atlas/domain`.
 * TOPIC  Module design: package entry points.
 * HOW    New feature modules (e.g. `src/segments/index.ts`) are NOT added here. They are imported
 *        through the package `exports` pattern `./*`, as `@atlas/domain/segments`, so no shared
 *        file needs editing when a module is added.
 */
export * from './core/index.ts';
export * from './entities/index.ts';
export * from './auth/index.ts';
export * from './flags/index.ts';
export * from './history/index.ts';
export * from './batching/index.ts';
export * from './graph/index.ts';
export * from './realtime/index.ts';
export * from './dev/index.ts';

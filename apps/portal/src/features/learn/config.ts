/**
 * WHAT   Constants for the Learn feature: where "View source" links point, and the storage key.
 * TOPIC  Configuration in one place.
 * WHY    The repository URL is set once in `shared/lib/source-url.ts` (the Study panel uses it
 *        too); Learn re-exports it so its own files keep one import path.
 */
export { SOURCE_BASE_URL, sourceUrl } from '@/shared/lib/source-url.ts';

/** localStorage key for lesson progress (completed lesson ids). */
export const PROGRESS_STORAGE_KEY = 'atlas.learn.progress.v1';

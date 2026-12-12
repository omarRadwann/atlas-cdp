/**
 * WHAT   Constants for the Learn feature: where "View source" links point, and the storage key.
 * TOPIC  Configuration in one place.
 * WHY    Stage 3 sets the real repository URL once here, and every SourceLink follows.
 */

/**
 * Base URL for "View source" links. A repo-relative path is appended.
 * PITFALL: if the repository moves or is renamed, change only this line.
 */
export const SOURCE_BASE_URL = 'https://github.com/omarRadwann/atlas-cdp/blob/main/';

/**
 * Builds the full URL for a repo-relative path.
 * @example sourceUrl('packages/ui/src/index.ts') // '<SOURCE_BASE_URL>packages/ui/src/index.ts'
 */
export function sourceUrl(path: string): string {
  return SOURCE_BASE_URL + path.replace(/^\.?\//, '');
}

/** localStorage key for lesson progress (completed lesson ids). */
export const PROGRESS_STORAGE_KEY = 'atlas.learn.progress.v1';

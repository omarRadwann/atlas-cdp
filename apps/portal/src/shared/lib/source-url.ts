/**
 * WHAT   Where "view source" links point: the GitHub repository of this project.
 * TOPIC  Configuration in one place, shared by the Learn feature and the Study panel.
 * WHY    Two parts of the app link to source files. Features must not import each other, so the
 *        base URL lives in `shared` and both read it from here.
 */

/**
 * Base URL for source links. A repo-relative path is appended.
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

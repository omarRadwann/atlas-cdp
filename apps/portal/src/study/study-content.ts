/**
 * WHAT   Finds every Study content file and returns all `StudyPage`s in chapter order.
 * WHY    Content is written in many files (one per part of the app). The panel must find them all
 *        without a hand-written list that someone forgets to update.
 * TOPIC  `import.meta.glob` as a registry; open/closed principle.
 * HOW    `import.meta.glob(['./content/*.ts', '!./content/types.ts'], { eager: true })` imports
 *        every content module. This file is only imported by the lazy panel and the lazy
 *        /study page, so the content is never on the first load.
 *        A module without a `pages` array is skipped here (the content validation test reports it).
 * TRADE-OFF  Eager import puts all content in one lazy chunk; per-page lazy loading would be
 *        smaller but would make "All pages" flashcards and the print guide async.
 * SAY IT "The content registry is a glob, so adding a content file is the whole registration."
 * SEE    apps/portal/src/app/features/registry.ts (the same idea for features),
 *        apps/portal/src/study/__tests__/content-validation.test.ts
 */
import type { StudyPage } from './content/types.ts';

export interface ContentModule {
  readonly pages?: unknown;
}

const modules = import.meta.glob<ContentModule>(['./content/*.ts', '!./content/types.ts'], { eager: true });

/**
 * Flattens modules into one list sorted by chapter (stable: file name, then position in the file).
 * Exported for tests.
 * @example collectPages({ './content/a.ts': { pages: [pageA] } })
 */
export function collectPages(found: Readonly<Record<string, ContentModule>>): StudyPage[] {
  const pages: { page: StudyPage; file: string; index: number }[] = [];
  for (const [file, mod] of Object.entries(found)) {
    if (!Array.isArray(mod.pages)) continue;
    // WHY the cast is safe enough: these are our own typed files; the compiler already checked
    // them against `StudyPage`, and the validation test checks them again.
    const list = mod.pages as readonly StudyPage[];
    list.forEach((page, index) => pages.push({ page, file, index }));
  }
  pages.sort((a, b) => a.page.chapter - b.page.chapter || a.file.localeCompare(b.file) || a.index - b.index);
  return pages.map((item) => item.page);
}

/** Every Study page, in chapter order. */
export const studyPages: readonly StudyPage[] = collectPages(modules);

/** The file names the glob found (for the validation test). */
export const contentFiles: readonly string[] = Object.keys(modules);

/** The raw modules (for the validation test). */
export const contentModules: Readonly<Record<string, ContentModule>> = modules;

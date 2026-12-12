/**
 * WHAT   A small Vite plugin: importing `x.lesson.tsx?lesson-meta` gives only the lesson's light
 *        metadata (`id`, `track`, `title`, `summary`, `order`), not its components.
 * WHY    The Learn list, search and sidebar need every lesson's title and summary. Importing the
 *        lesson files for that pulled every explanation and demo into one 1.5 MB chunk. With this
 *        plugin the index is a few kB, and each full lesson loads alone when it is opened.
 *        Lesson writers still add one file only; nothing is listed by hand.
 * TOPIC  Build tooling: a Vite plugin `load` hook with a query suffix; reading code with the
 *        TypeScript compiler API (an AST) instead of running it.
 * HOW    - The registry's `import.meta.glob(..., { query: '?lesson-meta' })` asks for every
 *          `lessons/<track>/<slug>.lesson.tsx` file with the `?lesson-meta` query.
 *        - `load` sees the query, reads the file, finds `export default defineLesson({ ... })`,
 *          and returns `export default { id, track, title, summary, order }` as plain data.
 *        - These fields must be literals (a string or a number), so they can be read without
 *          running the file. Anything else fails the build with a clear message.
 * TRADE-OFF  A build step that reads source code is a little "magic". The alternative was a
 *        hand-written index file next to the lessons, which can drift; a registry test checks
 *        that this plugin's output equals the real lesson objects, so drift cannot pass CI.
 * SAY IT "The index is metadata extracted at build time; the heavy lesson code is a lazy chunk per lesson."
 * SEE    apps/portal/src/features/learn/registry.ts, apps/portal/vite.config.ts, learn/performance/code-splitting
 */
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import type { Plugin } from 'vite';

/** The query that asks for metadata only. */
export const LESSON_META_QUERY = 'lesson-meta';

const STRING_FIELDS = ['id', 'track', 'title', 'summary'] as const;
const NUMBER_FIELDS = ['order'] as const;

export interface ExtractedLessonMeta {
  id: string;
  track: string;
  title: string;
  summary: string;
  order?: number;
}

function propertyName(name: ts.PropertyName): string | null {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
}

/** Finds the object literal in `export default defineLesson({ ... })`. */
function findLessonObject(file: ts.SourceFile): ts.ObjectLiteralExpression | null {
  for (const statement of file.statements) {
    if (!ts.isExportAssignment(statement) || statement.isExportEquals) continue;
    const call = statement.expression;
    if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) continue;
    if (call.expression.text !== 'defineLesson') continue;
    const [argument] = call.arguments;
    if (argument && ts.isObjectLiteralExpression(argument)) return argument;
  }
  return null;
}

/**
 * Reads the metadata fields of a lesson file without running it.
 * @example extractLessonMeta(source, 'state/zustand.lesson.tsx') // { id: 'state/zustand', track: 'state', ... }
 */
export function extractLessonMeta(source: string, fileName: string): ExtractedLessonMeta {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const lesson = findLessonObject(file);
  if (!lesson) throw new Error(`${fileName}: expected "export default defineLesson({ ... })".`);

  const strings = new Map<string, string>();
  let order: number | undefined;
  for (const property of lesson.properties) {
    if (!ts.isPropertyAssignment(property)) continue;
    const name = propertyName(property.name);
    const value = property.initializer;
    if (name !== null && (STRING_FIELDS as readonly string[]).includes(name)) {
      // A plain 'string' or a `template` with no ${...} inside.
      if (!ts.isStringLiteralLike(value)) {
        throw new Error(`${fileName}: "${name}" must be a plain string, so the Learn index can read it at build time.`);
      }
      strings.set(name, value.text);
    } else if (name !== null && (NUMBER_FIELDS as readonly string[]).includes(name)) {
      if (!ts.isNumericLiteral(value)) {
        throw new Error(`${fileName}: "${name}" must be a plain number, so the Learn index can read it at build time.`);
      }
      order = Number(value.text);
    }
  }

  const read = (field: (typeof STRING_FIELDS)[number]): string => {
    const value = strings.get(field);
    if (value === undefined) throw new Error(`${fileName}: the lesson has no "${field}".`);
    return value;
  };
  return {
    id: read('id'),
    track: read('track'),
    title: read('title'),
    summary: read('summary'),
    ...(order === undefined ? {} : { order }),
  };
}

/**
 * The plugin. Add it to `plugins` in vite.config.ts (it then also runs in Vitest).
 * @example plugins: [lessonMetaPlugin(), react()]
 */
export function lessonMetaPlugin(): Plugin {
  return {
    name: 'atlas:lesson-meta',
    // WHY 'pre': we answer the load ourselves, before other plugins read the .tsx file.
    enforce: 'pre',
    async load(id) {
      const [path, query] = id.split('?', 2);
      if (path === undefined || query === undefined || !new URLSearchParams(query).has(LESSON_META_QUERY)) {
        return null;
      }
      // In dev, editing the lesson file must refresh its metadata too.
      this.addWatchFile(path);
      const meta = extractLessonMeta(await readFile(path, 'utf8'), path);
      return `export default ${JSON.stringify(meta)};\n`;
    },
  };
}

/**
 * WHAT   Creates one editor store for one pipeline and provides it to the editor tree.
 * WHY    A module-level store would be shared by every editor and every test, and would keep
 *        stale state after navigating to another pipeline. One store per mounted editor avoids that.
 * TOPIC  Zustand with React context (the "store per component tree" pattern); lazy `useState` init.
 * HOW    `useState(() => createEditorStore(...))` runs the factory once per mount. The parent
 *        gives this component `key={pipeline.id}`, so opening another pipeline makes a new store.
 * TRADE-OFF  Context + store is a little more code than `create()` at module scope; the gain is
 *        isolation (tests, two editors side by side) and no manual reset.
 * SAY IT "Create the Zustand store in useState and pass it by context, so each editor gets its own."
 * SEE    apps/portal/src/features/pipelines/store.ts
 */
import type { Pipeline } from '@atlas/domain/pipelines';
import { useState, type ReactNode } from 'react';
import { createEditorStore, EditorStoreContext } from '../store.ts';

/**
 * Provides a fresh editor store seeded with `pipeline`.
 * @example
 * <EditorStoreProvider key={pipeline.id} pipeline={pipeline} readOnly={!canWrite}>
 *   <PipelineEditor />
 * </EditorStoreProvider>
 */
export function EditorStoreProvider({
  pipeline,
  readOnly,
  children,
}: {
  pipeline: Pipeline;
  readOnly: boolean;
  children: ReactNode;
}) {
  // WHY the lazy initialiser: `createEditorStore(...)` in the body would build a new store on
  // every render and throw away the user's work.
  const [store] = useState(() => createEditorStore({ pipeline, readOnly }));
  return <EditorStoreContext value={store}>{children}</EditorStoreContext>;
}

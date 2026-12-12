/**
 * WHAT   Export the open pipeline to a JSON file, and import one back (as an undoable step).
 * WHY    Users back up and share pipelines. Import must never trust the file.
 * TOPIC  Files in the browser (Blob, object URLs, `File.text()`); parsing untrusted input;
 *        undoable replace.
 * HOW    Export: build the text with the domain's `toPipelineFile`, wrap it in a Blob, click a
 *        temporary link, then revoke the object URL (or the Blob stays in memory).
 *        Import: `file.text()` -> `parsePipelineFile` (a `Result`). Success replaces the graph
 *        through a command, so Ctrl+Z brings the old pipeline back. Failure shows the reasons.
 * TRADE-OFF  We keep the current pipeline's id and version and only replace its content.
 *        Importing as a NEW pipeline would be another valid design (a POST instead).
 * SAY IT "An import is just another command, so it is undoable like any edit."
 * SEE    packages/domain/src/pipelines/serialize.ts
 */
import { parsePipelineFile, toPipelineFile, type ImportProblem } from '@atlas/domain/pipelines';
import { useCallback } from 'react';
import { toEditorGraph, toPipelineGraph } from '../model/flow-types.ts';
import { useEditorStoreApi } from '../store.ts';

/** A safe file name from a pipeline name. @example fileNameFor('UAE / web') // 'uae-web.pipeline.json' */
export function fileNameFor(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'pipeline'}.pipeline.json`;
}

/**
 * Export and import helpers for the open pipeline.
 * @example
 * const { exportFile, importFile } = useImportExport();
 * const problems = await importFile(file); // [] when it worked
 */
export function useImportExport() {
  const store = useEditorStoreApi();

  const exportFile = useCallback(() => {
    const graph = toPipelineGraph(store.getState());
    const blob = new Blob([toPipelineFile(graph, new Date())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileNameFor(graph.name);
    link.click();
    // PITFALL: forgetting revokeObjectURL keeps the Blob alive until the page closes.
    URL.revokeObjectURL(url);
  }, [store]);

  const importFile = useCallback(
    async (file: File): Promise<readonly ImportProblem[]> => {
      const result = parsePipelineFile(await file.text());
      if (!result.ok) return result.error;
      store.getState().actions.importGraph(toEditorGraph(result.value));
      return [];
    },
    [store],
  );

  return { exportFile, importFile };
}

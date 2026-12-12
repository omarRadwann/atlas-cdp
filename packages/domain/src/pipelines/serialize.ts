/**
 * WHAT   Export and import of a pipeline as a JSON file.
 * WHY    Users share pipelines and keep backups. An imported file is untrusted input: it may be
 *        from an old version, hand-edited, or not a pipeline at all.
 * TOPIC  Parsing untrusted input ("parse, don't validate"); versioned file formats; `Result`.
 * HOW    The file has a `format` tag and a `formatVersion`, so a future version 2 can be
 *        migrated instead of failing silently. `parsePipelineFile` goes from `string` to
 *        `Result<PipelineGraph, ImportProblem[]>` in three steps: JSON syntax, the zod schema,
 *        then references (unique ids, edges that point at real nodes and ports).
 * TRADE-OFF  We reject a file with any broken reference instead of "repairing" it. Repairing
 *        is friendlier but can hide data loss.
 * SAY IT "An imported file is unknown data: parse it with a schema and return a Result, never cast it."
 * SEE    apps/portal/src/features/pipelines/hooks/useImportExport.ts
 */
import { z } from 'zod';
import { err, ok, type Result } from '../core/result.ts';
import { nodeCatalogue, type NodeCatalogue } from './catalogue.ts';
import { PipelineGraphSchema, type PipelineGraph } from './pipeline.ts';

export const PIPELINE_FILE_FORMAT = 'atlas-pipeline';

export const PipelineFileSchema = PipelineGraphSchema.extend({
  format: z.literal(PIPELINE_FILE_FORMAT),
  formatVersion: z.literal(1),
  exportedAt: z.string().optional(),
});
export type PipelineFile = z.infer<typeof PipelineFileSchema>;

/** What can be wrong with an imported file. */
export type ImportProblem =
  | { readonly code: 'not-json' }
  | { readonly code: 'schema'; readonly path: string; readonly message: string }
  | { readonly code: 'duplicate-id'; readonly id: string }
  | { readonly code: 'missing-node'; readonly edgeId: string; readonly nodeId: string }
  | { readonly code: 'unknown-port'; readonly edgeId: string; readonly port: string };

/**
 * Builds the JSON text for a download.
 * @example
 * const text = toPipelineFile(graph, new Date());
 */
export function toPipelineFile(graph: PipelineGraph, exportedAt: Date): string {
  const file: PipelineFile = {
    format: PIPELINE_FILE_FORMAT,
    formatVersion: 1,
    exportedAt: exportedAt.toISOString(),
    name: graph.name,
    nodes: graph.nodes,
    edges: graph.edges,
  };
  return JSON.stringify(file, null, 2);
}

/**
 * Parses a file's text into a pipeline graph, or lists every problem.
 * @example
 * const result = parsePipelineFile(await file.text());
 * if (result.ok) importGraph(result.value); else showProblems(result.error);
 */
export function parsePipelineFile(
  text: string,
  catalogue: NodeCatalogue = nodeCatalogue,
): Result<PipelineGraph, ImportProblem[]> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return err([{ code: 'not-json' }]);
  }

  const parsed = PipelineFileSchema.safeParse(raw);
  if (!parsed.success) {
    return err(
      parsed.error.issues
        .slice(0, 5)
        .map((issue) => ({ code: 'schema', path: issue.path.join('.'), message: issue.message })),
    );
  }

  const { name, nodes, edges } = parsed.data;
  const problems: ImportProblem[] = [];
  const seen = new Set<string>();
  for (const id of [...nodes.map((n) => n.id), ...edges.map((e) => e.id)]) {
    if (seen.has(id)) problems.push({ code: 'duplicate-id', id });
    seen.add(id);
  }
  const nodesById = new Map(nodes.map((n) => [n.id, n]));
  for (const edge of edges) {
    const source = nodesById.get(edge.source);
    const target = nodesById.get(edge.target);
    if (!source) problems.push({ code: 'missing-node', edgeId: edge.id, nodeId: edge.source });
    if (!target) problems.push({ code: 'missing-node', edgeId: edge.id, nodeId: edge.target });
    if (source && !catalogue.find(source.kind)?.outputs.some((p) => p.id === edge.sourcePort)) {
      problems.push({ code: 'unknown-port', edgeId: edge.id, port: edge.sourcePort });
    }
    if (target && !catalogue.find(target.kind)?.inputs.some((p) => p.id === edge.targetPort)) {
      problems.push({ code: 'unknown-port', edgeId: edge.id, port: edge.targetPort });
    }
  }
  return problems.length > 0 ? err(problems) : ok({ name, nodes, edges });
}

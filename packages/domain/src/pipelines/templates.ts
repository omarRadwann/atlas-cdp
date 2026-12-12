/**
 * WHAT   Ready-made pipeline graphs: the "starter" template and the seed pipelines of the mock server.
 * WHY    A new user should see a working pipeline at once, and tests need known graphs.
 * TOPIC  Test data as code; invented names only.
 * HOW    Small helpers (`node`, `edge`) fill in default settings from the catalogue, so a
 *        template lists only what is special about it.
 * TRADE-OFF  Templates in code are typed and reviewed; templates loaded from JSON would let
 *        non-developers edit them, but need their own validation step.
 * SAY IT "Seed data goes through the same constructors as user data, so it is always valid."
 * SEE    packages/mock-server/src/pipelines/store.ts
 */
import { defaultConfig, type NodeKind } from './catalogue.ts';
import type { PipelineEdge, PipelineGraph, PipelineNode } from './pipeline.ts';

/**
 * Builds a node with the kind's default settings.
 * @example templateNode('n1', 'filter', 'Only UAE', 240, 80)
 */
export function templateNode(
  id: string,
  kind: NodeKind,
  label: string,
  x: number,
  y: number,
  config: Record<string, unknown> = {},
): PipelineNode {
  return { id, kind, label, position: { x, y }, config: { ...defaultConfig(kind), ...config } };
}

/**
 * Builds an edge from `source.sourcePort` to `target.targetPort`.
 * @example templateEdge('n1', 'n2')
 */
export function templateEdge(source: string, target: string, sourcePort = 'out', targetPort = 'in'): PipelineEdge {
  return { id: `e_${source}_${sourcePort}_${target}_${targetPort}`, source, sourcePort, target, targetPort };
}

/**
 * Web events -> filter -> identity resolution -> segment store. Valid and runnable.
 * `segmentName` names the segment the last node writes to (used by the segment -> pipeline link).
 * @example starterGraph('Feed gold fans', 'Gold fans')
 */
export function starterGraph(name: string, segmentName?: string): PipelineGraph {
  return {
    name,
    nodes: [
      templateNode('n_web', 'web-events', 'Website events', 0, 80),
      templateNode('n_filter', 'filter', 'Only UAE visitors', 280, 80),
      templateNode('n_identity', 'identity-resolution', 'Match people', 560, 80),
      segmentName === undefined
        ? templateNode('n_segment', 'segment-store', 'UAE shoppers', 840, 80)
        : templateNode('n_segment', 'segment-store', segmentName, 840, 80, { segmentName }),
    ],
    edges: [
      templateEdge('n_web', 'n_filter'),
      templateEdge('n_filter', 'n_identity'),
      templateEdge('n_identity', 'n_segment'),
    ],
  };
}

/** The seed pipelines of the mock server (names are invented). */
export function seedGraphs(): PipelineGraph[] {
  return [
    starterGraph('Website to UAE segment'),
    {
      name: 'App and CRM to email',
      nodes: [
        templateNode('n_app', 'mobile-app', 'Shopper app', 0, 0),
        templateNode('n_crm', 'crm-file', 'Store contacts', 0, 180),
        templateNode('n_map', 'map-fields', 'Rename CRM columns', 280, 180),
        templateNode('n_identity', 'identity-resolution', 'Match people', 560, 80),
        templateNode('n_dedupe', 'deduplicate', 'One row per email', 840, 80),
        templateNode('n_email', 'email-tool', 'Newsletter list', 1120, 0),
        templateNode('n_wh', 'warehouse', 'Profiles table', 1120, 180, { table: 'analytics.profiles' }),
      ],
      edges: [
        templateEdge('n_app', 'n_identity'),
        templateEdge('n_crm', 'n_map'),
        templateEdge('n_map', 'n_identity'),
        templateEdge('n_identity', 'n_dedupe'),
        templateEdge('n_dedupe', 'n_email'),
        templateEdge('n_dedupe', 'n_wh'),
      ],
    },
    {
      name: 'Orders stream (needs work)',
      nodes: [
        templateNode('n_orders', 'streaming-topic', 'Orders topic', 0, 80),
        templateNode('n_window', 'aggregate-window', 'Hourly totals', 280, 80, { metric: 'sum' }),
        templateNode('n_ads', 'ad-audience', 'Big spenders', 560, 80),
      ],
      // Intentionally unfinished: the ad audience is not connected, so the validator has work to show.
      edges: [templateEdge('n_orders', 'n_window')],
    },
  ];
}

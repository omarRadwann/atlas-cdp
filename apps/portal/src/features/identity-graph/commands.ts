/**
 * WHAT   Undoable commands for merge and split, built from the server's answer.
 * WHY    Merge and split change data on the server, but undo must also be instant on screen.
 *        Each command knows how to change the local graph (apply / revert) AND which server
 *        call matches each direction (the effect).
 * TOPIC  Command pattern (domain/history); effects as data; invertible patches.
 * HOW    The state of the history is `{ graph, effect }`.
 *        - `apply` applies the server's patch and sets `effect` to the forward call.
 *        - `revert` applies the inverted patch and sets `effect` to the backward call:
 *          the backward call of a merge is a split that re-creates the merged person (with
 *          the same id); the backward call of a split is a merge of the new person back.
 *        The store reads `effect` after undo/redo and the hook sends it to the server.
 *        Commands stay pure: they never call fetch themselves.
 * TRADE-OFF  The local graph is reverted before the server agrees (optimistic); if the call
 *        fails we redo locally to roll back. A pessimistic undo (wait, then change) is
 *        simpler but feels slow.
 * SAY IT "A command returns its server call as data; the store stays pure and the hook does the I/O."
 * SEE    packages/domain/src/history/history.ts, apps/portal/src/features/identity-graph/hooks/useIdentityActions.ts
 */
import type { Command } from '@atlas/domain';
import {
  applyPatch,
  invertPatch,
  isPersonNode,
  type GraphPatch,
  type IdentityGraph,
  type MergeRequest,
  type MergeResponse,
  type SplitRequest,
  type SplitResponse,
} from '@atlas/domain/identity-graph';
import type { IdentityEffect } from './api.ts';

/** What the undo history stores: the working graph plus the server call of the last step. */
export interface ExplorerDoc {
  readonly graph: IdentityGraph;
  readonly effect: IdentityEffect | null;
}

/**
 * A command that applies a patch, with the server effect for each direction.
 * @example patchCommand('Merge', patch, forward, backward)
 */
export function patchCommand(
  label: string,
  patch: GraphPatch,
  forward: IdentityEffect,
  backward: IdentityEffect,
): Command<ExplorerDoc> {
  const inverse = invertPatch(patch);
  return {
    label,
    apply: (doc) => ({ graph: applyPatch(doc.graph, patch), effect: forward }),
    revert: (doc) => ({ graph: applyPatch(doc.graph, inverse), effect: backward }),
  };
}

/**
 * The command for a merge the server has done.
 * @example history.execute(doc, mergeCommand('Merge Sara into Omar', request, response))
 */
export function mergeCommand(label: string, request: MergeRequest, response: MergeResponse): Command<ExplorerDoc> {
  const merged = response.patch.removeNodes.filter(isPersonNode).find((node) => node.id === request.mergeId);
  if (!merged) throw new Error('The merge response does not contain the merged person');
  return patchCommand(
    label,
    response.patch,
    { type: 'merge', body: request },
    {
      type: 'split',
      body: { personId: request.keepId, move: response.moved, keepShared: response.shared, target: merged },
    },
  );
}

/**
 * The command for a split the server has done.
 * WHY the explicit target on redo: redo must re-create the SAME person id, or later commands
 * in the history would point at a person that does not exist.
 * @example history.execute(doc, splitCommand('Split 2 identifiers', request, response))
 */
export function splitCommand(label: string, request: SplitRequest, response: SplitResponse): Command<ExplorerDoc> {
  return patchCommand(
    label,
    response.patch,
    { type: 'split', body: { ...request, target: response.target } },
    { type: 'merge', body: { keepId: request.personId, mergeId: response.target.id } },
  );
}

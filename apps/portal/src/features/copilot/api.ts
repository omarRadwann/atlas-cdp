/**
 * WHAT   The co-pilot's one server call: save an accepted answer as a new draft segment.
 * WHY    On the /copilot page "accept" means "create a segment I can open in the builder".
 * TOPIC  Feature boundaries: talk to the shared HTTP API, not to another feature's internals;
 *        validate the response with the domain schema.
 * HOW    POST /segments with a `SegmentDraft` (status `draft`, manual schedule). The response is
 *        parsed with `SegmentSchema`, so the page gets a typed `Segment` with its new id.
 * TRADE-OFF  The segments feature has its own `createSegment`; importing it would reach into
 *        that feature's private files. Both call the same endpoint, so this small copy is safer
 *        than a hidden dependency.
 * SAY IT "Features share the API contract and the domain schemas, not each other's code."
 * SEE    apps/portal/src/features/segments/api.ts, packages/domain/src/segments/schema.ts
 */
import { SegmentSchema, type SegmentDraft, type SegmentGroup } from '@atlas/domain/segments';
import type { HttpClient } from '@/shared/api/http-client.ts';

/** The longest segment name the API accepts. */
const MAX_NAME = 80;

/**
 * Builds the draft for a sentence. Long sentences are shortened to fit the name limit.
 * @example draftFromAnswer(root, 'Co-pilot: Gold customers', 'Made by the co-pilot')
 */
export function draftFromAnswer(root: SegmentGroup, name: string, description: string): SegmentDraft {
  const shortName = name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1).trimEnd()}…` : name;
  return {
    name: shortName,
    description: description.slice(0, 280),
    status: 'draft',
    schedule: { kind: 'manual' },
    root,
  };
}

/** POST the draft. @example const segment = await createDraftSegment(http, draft) */
export function createDraftSegment(http: HttpClient, draft: SegmentDraft) {
  return http.post('/segments', draft, SegmentSchema);
}

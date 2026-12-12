/**
 * WHAT   Public helpers of the segments mock (`@atlas/mock-server/segments`), for tests.
 * TOPIC  Module design: tests reset mock state through a small, explicit API.
 * HOW    `resetSegments()` puts the seeded segments back; call it in `afterEach` of tests that
 *        create, edit or delete segments. `simulateTeammateEdit` triggers a 409 on the next save.
 */
export { getSegment, resetSegments, simulateTeammateEdit } from './store.ts';
export { estimateAudience, SCAN_SIZE } from './estimate.ts';

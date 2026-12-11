/**
 * WHAT   Package root of `@atlas/mock-server`: the handler list and test/dev helpers.
 * TOPIC  Module design.
 * HOW    The browser entry is `@atlas/mock-server/browser`; the Node entry is `@atlas/mock-server/node`.
 *        Folders with an `index.ts` are importable as `@atlas/mock-server/<folder>`.
 */
export { handlers } from './handlers.ts';
export { resetSettings, updateSettings, getSettings, type MockSettings } from './db/settings.ts';
export { resetFlags } from './flags/store.ts';

/**
 * WHAT   Collects every mock handler in the package, automatically.
 * WHY    Stage 2 features add their own `src/<name>/handlers.ts`. If this file listed them by
 *        hand, every feature would edit it and parallel work would conflict.
 * TOPIC  Open/closed principle; Vite `import.meta.glob` self-registration.
 * HOW    `import.meta.glob('./*\/handlers.ts', { eager: true })` is replaced at build time by
 *        static imports of every matching file. Each module exports `handlers: AnyHandler[]`.
 *        Folders are sorted by name so the order is stable.
 * TRADE-OFF  Registration is implicit: you cannot see the list in one place. A wrong export
 *        name is caught by the type check below at run time and in tests.
 * SAY IT "New handlers register themselves by file convention; no central file changes."
 * SEE    packages/mock-server/src/browser.ts, packages/mock-server/src/node.ts
 */
import type { AnyHandler } from 'msw';

interface HandlerModule {
  readonly handlers?: readonly AnyHandler[];
}

const modules = import.meta.glob<HandlerModule>('./*/handlers.ts', { eager: true });

/** Every handler from every `src/<folder>/handlers.ts`, in folder-name order. */
export const handlers: AnyHandler[] = Object.keys(modules)
  .sort()
  .flatMap((path) => {
    const mod = modules[path];
    if (!mod?.handlers) {
      throw new Error(`${path} must export "handlers: AnyHandler[]"`);
    }
    return [...mod.handlers];
  });

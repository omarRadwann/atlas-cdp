/**
 * WHAT   `startApp`: the first actions after the context exists (restore session, load flags).
 * TOPIC  Startup sequence.
 * HOW    Flags are public, so they load at once. A saved token is checked with the server.
 * SEE    apps/portal/src/app/bootstrap.ts
 * WHY    Start-up requests should begin before the first render, not inside a component effect.
 * TRADE-OFF  Kicking off requests outside React means components must handle the "loading" state explicitly.
 * SAY IT "Start fetching before rendering, so the network and React work in parallel."
 */
import type { AppContext } from './bootstrap.ts';
import { fetchFlags } from './store/flags-slice.ts';
import { restoreSession } from './store/session-slice.ts';

/** Kicks off start-up requests. @example startApp(ctx) */
export function startApp(context: AppContext): void {
  void context.store.dispatch(fetchFlags());
  if (context.store.getState().session.status === 'restoring') void context.store.dispatch(restoreSession());
}

/**
 * WHAT   Listener middleware: side effects that react to actions.
 * WHY    Saving to storage and showing error toasts are side effects. They must not live in
 *        reducers (which must be pure) and should not be repeated in every component.
 * TOPIC  Redux Toolkit listener middleware; the Observer pattern for actions.
 * HOW    1. Any preferences action -> save preferences to localStorage.
 *        2. Sign-in / restore -> save the token. Sign-out, or a restore the server answers
 *           with 401 -> remove it. A restore that fails with a network error or a 5xx KEEPS
 *           the token: the guard shows a full-page error with Retry instead.
 *        3. Any thunk rejected with an ApiError -> show an error toast (but not for
 *           cancelled requests or a failed session restore, which has its own page).
 * TRADE-OFF  Effects are less visible than inline code; the devtools action log helps.
 * SAY IT "Listeners keep side effects out of reducers and out of components."
 * SEE    apps/portal/src/app/store/store.ts, learn/state/redux-toolkit
 */
import { createListenerMiddleware, isAnyOf, isFulfilled, isRejectedWithValue } from '@reduxjs/toolkit';
import { apiErrorMessage, isApiError } from '@atlas/domain';
import arCommon from '../i18n/locales/ar.json';
import enCommon from '../i18n/locales/en.json';
import { addToast } from './notifications-slice.ts';
import { PREFERENCES_STORAGE_KEY, preferencesSlice } from './preferences-slice.ts';
import { isSessionRejected, restoreSession, signIn, signOut, TOKEN_STORAGE_KEY } from './session-slice.ts';
import type { AppDispatch, RootState } from './store.ts';

/** The listener middleware instance (added to the store in store.ts). @example getDefault().prepend(listenerMiddleware.middleware) */
export const listenerMiddleware = createListenerMiddleware();
const startAppListening = listenerMiddleware.startListening.withTypes<RootState, AppDispatch>();

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

startAppListening({
  predicate: (action) => action.type.startsWith(`${preferencesSlice.name}/`),
  effect: (_action, api) => {
    safeStorage()?.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(api.getState().preferences));
  },
});

startAppListening({
  predicate: isFulfilled(signIn, restoreSession),
  effect: (action) => {
    // WHY match again: listener effects receive the base Action type, so we narrow it here.
    if (signIn.fulfilled.match(action) || restoreSession.fulfilled.match(action)) {
      safeStorage()?.setItem(TOKEN_STORAGE_KEY, action.payload.token);
    }
  },
});

startAppListening({
  matcher: isAnyOf(signOut.pending, restoreSession.rejected),
  effect: (action) => {
    // PITFALL: removing the token on EVERY failed restore signs the user out after a single
    // server error. Only a 401 proves the token is dead.
    if (restoreSession.rejected.match(action) && !isSessionRejected(action.payload)) return;
    safeStorage()?.removeItem(TOKEN_STORAGE_KEY);
  },
});

startAppListening({
  predicate: (action) => isRejectedWithValue(action),
  effect: (action, api) => {
    // WHY check again: the predicate does not narrow the action type for the effect.
    if (!isRejectedWithValue(action)) return;
    const error = action.payload;
    if (!isApiError(error) || error.kind === 'aborted') return;
    // A failed restore needs no toast: a 401 just shows the sign-in page, and any other
    // failure shows the full-page "could not check your session" error in RequireSession.
    if (restoreSession.rejected.match(action)) return;
    // WHY read the bundle directly: a listener runs outside React and has no `t()`. The current
    // language is in the store, and the text lives in the shell's locale files like every other.
    const common = api.getState().preferences.language === 'ar' ? arCommon : enCommon;
    api.dispatch(addToast({ title: common.errors.toastTitle, description: apiErrorMessage(error), tone: 'error' }));
  },
});

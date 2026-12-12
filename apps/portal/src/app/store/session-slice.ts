/**
 * WHAT   Redux slice for the session: who is signed in, their role and permissions.
 * WHY    The session is read everywhere (nav, guards, PII masking) and changes rarely:
 *        a good fit for global client state with devtools.
 * TOPIC  Redux Toolkit: createSlice, async thunks, extraReducers, memoised selectors.
 * HOW    `status` is a small state machine:
 *          anonymous --sign in--> authenticated
 *          (saved token) restoring --200--> authenticated
 *          restoring --401--> anonymous (the token is dead: forget it)
 *          restoring --network error or 5xx--> restore-failed (keep the token; Retry -> restoring)
 *        On start, a saved token means 'restoring' until GET /api/session answers.
 *        Thunks talk to the API through the injected HttpClient and reject with an ApiError.
 *        The token is saved by a listener (see listeners.ts), not inside the reducer:
 *        reducers must stay pure.
 * TRADE-OFF  The session could live in TanStack Query (it is server data), but every part of
 *        the shell needs it synchronously, and Redux devtools make role switching visible.
 * SAY IT "Reducers stay pure; side effects like storage live in thunks and listeners."
 * SEE    apps/portal/src/app/store/listeners.ts, learn/state/redux-toolkit
 */
import { createSelector, createSlice } from '@reduxjs/toolkit';
import {
  apiErrorMessage,
  hasPermission,
  isApiError,
  SessionSchema,
  type Permission,
  type Role,
  type Session,
  type User,
} from '@atlas/domain';
import { z } from 'zod';
import { toApiError } from '@/shared/api/api-exception.ts';
import { createAppAsyncThunk } from './thunk.ts';
import type { RootState } from './store.ts';

export const TOKEN_STORAGE_KEY = 'atlas.token';

/** The states of the session machine (see the header). */
export type SessionStatus = 'anonymous' | 'restoring' | 'restore-failed' | 'authenticated';

export interface SessionState {
  status: SessionStatus;
  token: string | null;
  user: User | null;
  permissions: Permission[];
  /**
   * Message of the last sign-in or restore failure (a string: Immer drafts of readonly unions are
   * awkward). In 'restore-failed' it says why the session could not be checked.
   */
  error: string | null;
}

/** Initial state; a saved token means we try to restore the session. @example initialSessionState('abc') */
export function initialSessionState(savedToken: string | null): SessionState {
  return {
    status: savedToken ? 'restoring' : 'anonymous',
    token: savedToken,
    user: null,
    permissions: [],
    error: null,
  };
}

/**
 * Does this error prove the saved token is no good? Only a 401 does. A network error or a 5xx
 * says nothing about the token: the server was just not able to answer this time.
 * @example isSessionRejected({ kind: 'http', status: 401, code: 'unauthenticated', message: '' }) // true
 * WHY: signing the user out on any error turns a short server problem into a lost session.
 */
export function isSessionRejected(error: unknown): boolean {
  return isApiError(error) && error.kind === 'http' && error.status === 401;
}

/** Signs in as a role (no password in this demo). @example dispatch(signIn('analyst')) */
export const signIn = createAppAsyncThunk('session/signIn', async (role: Role, { extra, rejectWithValue }) => {
  try {
    return await extra.http.post('/session', { role }, SessionSchema);
  } catch (error) {
    return rejectWithValue(toApiError(error));
  }
});

/** Restores the session from the saved token. @example dispatch(restoreSession()) */
export const restoreSession = createAppAsyncThunk<Session>(
  'session/restore',
  async (_arg, { extra, rejectWithValue }) => {
    try {
      return await extra.http.get('/session', SessionSchema);
    } catch (error) {
      return rejectWithValue(toApiError(error));
    }
  },
);

/** Signs out. @example dispatch(signOut()) */
export const signOut = createAppAsyncThunk<undefined>('session/signOut', async (_arg, { extra }) => {
  // Sign-out always succeeds locally, even if the server call fails.
  await extra.http.delete('/session', z.undefined()).catch(() => undefined);
  return undefined;
});

function applySession(state: SessionState, session: Session): void {
  state.status = 'authenticated';
  state.token = session.token;
  state.user = session.user;
  state.permissions = session.permissions;
  state.error = null;
}

/** The session slice. @example sessionSlice.reducer(state, signIn.fulfilled(...)) */
export const sessionSlice = createSlice({
  name: 'session',
  initialState: initialSessionState(null),
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(signIn.fulfilled, (state, action) => {
        // Immer lets us "mutate" the draft; RTK produces a new immutable state.
        applySession(state, action.payload);
      })
      .addCase(signIn.rejected, (state, action) => {
        state.error = action.payload ? apiErrorMessage(action.payload) : (action.error.message ?? 'Sign-in failed');
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        applySession(state, action.payload);
      })
      .addCase(restoreSession.pending, (state) => {
        // Also the Retry path: 'restore-failed' -> 'restoring'. The token stays.
        state.status = 'restoring';
        state.error = null;
      })
      .addCase(restoreSession.rejected, (state, action) => {
        // PITFALL: treating every failure as "signed out" logs the user out after one 500 or a
        // dropped connection, and the listener then deletes a token that was still good.
        if (isSessionRejected(action.payload)) return initialSessionState(null);
        state.status = 'restore-failed';
        state.error = action.payload ? apiErrorMessage(action.payload) : (action.error.message ?? 'Network error');
        return undefined;
      })
      .addCase(signOut.pending, () => initialSessionState(null));
  },
});

/** Whole session state. @example useAppSelector(selectSession) */
export const selectSession = (state: RootState) => state.session;
/** Signed-in user or null. @example useAppSelector(selectUser) */
export const selectUser = (state: RootState) => state.session.user;
/** Permissions of the signed-in user. @example useAppSelector(selectPermissions) */
export const selectPermissions = (state: RootState) => state.session.permissions;

/**
 * Memoised selector factory: "does the user have this permission?".
 * @example const canEdit = useAppSelector(selectHasPermission('segments:write'));
 */
export const selectHasPermission = (permission: Permission) =>
  createSelector([selectPermissions], (permissions) => hasPermission(permissions, permission));

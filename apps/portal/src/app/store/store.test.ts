/**
 * WHAT   Tests for the Redux slices, thunks and listeners, with the real mock API.
 * TOPIC  Testing Redux Toolkit: real store, injected HttpClient, MSW.
 */
import { server } from '@atlas/mock-server/node';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { createTestContext } from '@/shared/test/render.tsx';
import { fetchFlags, selectFlagEnabled, updateFlag } from './flags-slice.ts';
import { addToast, dismissToast, notificationsSlice } from './notifications-slice.ts';
import { loadPreferences, PREFERENCES_STORAGE_KEY, setLanguage, setTheme } from './preferences-slice.ts';
import {
  isSessionRejected,
  restoreSession,
  selectHasPermission,
  signIn,
  signOut,
  TOKEN_STORAGE_KEY,
} from './session-slice.ts';

describe('session slice', () => {
  it('signs in, stores the token and exposes permissions', async () => {
    const { store } = createTestContext();
    await store.dispatch(signIn('analyst'));
    const state = store.getState();
    expect(state.session.status).toBe('authenticated');
    expect(state.session.user?.role).toBe('analyst');
    expect(selectHasPermission('pii:read')(state)).toBe(true);
    expect(selectHasPermission('flags:write')(state)).toBe(false);
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe(state.session.token);
  });

  it('restores a session from the token, and signs out', async () => {
    const { store } = createTestContext();
    await store.dispatch(signIn('viewer'));
    await store.dispatch(restoreSession());
    expect(store.getState().session.user?.role).toBe('viewer');
    await store.dispatch(signOut());
    expect(store.getState().session.status).toBe('anonymous');
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('drops a bad saved token without an error toast', async () => {
    const { store } = createTestContext();
    await store.dispatch(restoreSession());
    expect(store.getState().session.status).toBe('anonymous');
    expect(store.getState().notifications.toasts).toEqual([]);
  });

  it('keeps the token and goes to restore-failed when the server answers 500', async () => {
    const { store } = createTestContext();
    await store.dispatch(signIn('analyst'));
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    server.use(
      http.get('*/api/session', () => HttpResponse.json({ code: 'injected', message: 'Boom' }, { status: 500 }), {
        once: true,
      }),
    );
    await store.dispatch(restoreSession());
    expect(store.getState().session.status).toBe('restore-failed');
    expect(store.getState().session.error).toMatch(/500/);
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe(token);
    expect(store.getState().notifications.toasts).toEqual([]);

    // Retry: the server is fine again, so the same token restores the session.
    const retry = store.dispatch(restoreSession());
    expect(store.getState().session.status).toBe('restoring');
    await retry;
    expect(store.getState().session.status).toBe('authenticated');
    expect(store.getState().session.error).toBeNull();
  });

  it('keeps the token on a network error', async () => {
    const { store } = createTestContext();
    await store.dispatch(signIn('viewer'));
    server.use(http.get('*/api/session', () => HttpResponse.error(), { once: true }));
    await store.dispatch(restoreSession());
    expect(store.getState().session.status).toBe('restore-failed');
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).not.toBeNull();
  });

  it('signs out and removes the token only on a 401', async () => {
    const { store } = createTestContext();
    await store.dispatch(signIn('viewer'));
    server.use(
      http.get('*/api/session', () => HttpResponse.json({ code: 'unauthenticated', message: 'No' }, { status: 401 }), {
        once: true,
      }),
    );
    await store.dispatch(restoreSession());
    expect(store.getState().session.status).toBe('anonymous');
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('isSessionRejected is true only for a 401', () => {
    expect(isSessionRejected({ kind: 'http', status: 401, code: 'unauthenticated', message: '' })).toBe(true);
    expect(isSessionRejected({ kind: 'http', status: 500, code: 'injected', message: '' })).toBe(false);
    expect(isSessionRejected({ kind: 'network', message: 'Failed to fetch' })).toBe(false);
    expect(isSessionRejected('not an error')).toBe(false);
  });
});

describe('flags slice', () => {
  it('loads flags', async () => {
    const { store } = createTestContext();
    await store.dispatch(fetchFlags());
    expect(selectFlagEnabled(store.getState(), 'copilot')).toBe(true);
  });

  it('rolls back an optimistic change the server refuses, and shows a toast', async () => {
    const { store } = createTestContext();
    await store.dispatch(fetchFlags());
    await store.dispatch(signIn('marketer'));
    const pending = store.dispatch(updateFlag({ key: 'copilot', enabled: false }));
    expect(selectFlagEnabled(store.getState(), 'copilot')).toBe(false); // optimistic
    await pending;
    expect(selectFlagEnabled(store.getState(), 'copilot')).toBe(true); // rolled back
    expect(store.getState().notifications.toasts[0]?.description).toMatch(/403/);
  });

  it('lets an admin change a flag', async () => {
    const { store } = createTestContext();
    await store.dispatch(fetchFlags());
    await store.dispatch(signIn('admin'));
    await store.dispatch(updateFlag({ key: 'copilot', enabled: false }));
    expect(selectFlagEnabled(store.getState(), 'copilot')).toBe(false);
  });
});

describe('preferences slice', () => {
  it('persists changes through the listener and reads them back validated', () => {
    const { store } = createTestContext();
    store.dispatch(setTheme('dark'));
    store.dispatch(setLanguage('ar'));
    expect(loadPreferences(localStorage)).toMatchObject({ theme: 'dark', language: 'ar' });
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ theme: 'neon' }));
    expect(loadPreferences(localStorage).theme).toBe('system');
  });
});

describe('notifications slice', () => {
  it('adds toasts with generated ids and keeps at most four', () => {
    let state = notificationsSlice.getInitialState();
    for (let i = 0; i < 6; i++) state = notificationsSlice.reducer(state, addToast({ title: `t${String(i)}` }));
    expect(state.toasts.map((t) => t.title)).toEqual(['t2', 't3', 't4', 't5']);
    const id = state.toasts[0]?.id ?? '';
    expect(id).toHaveLength(8);
    state = notificationsSlice.reducer(state, dismissToast(id));
    expect(state.toasts).toHaveLength(3);
  });
});

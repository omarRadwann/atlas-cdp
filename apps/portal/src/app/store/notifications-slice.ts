/**
 * WHAT   Redux slice for toast notifications.
 * WHY    Any code (a component, a thunk, middleware) may need to show a message.
 *        Keeping toasts as plain data in the store makes that possible without callbacks.
 * TOPIC  Redux Toolkit: `prepare` callbacks for impure values (ids, time).
 * HOW    `addToast` uses `prepare` to create the id with nanoid, so the reducer stays pure
 *        (same action -> same state). The `Toaster` component renders the list.
 * SAY IT "Random ids are made in prepare, not in the reducer, so reducers stay deterministic."
 * SEE    packages/ui/src/components/toast.tsx, apps/portal/src/app/store/listeners.ts
 * TRADE-OFF  Toasts in Redux cost an action per message; a toast library with its own store would be shorter.
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { ToastItem } from '@atlas/ui';
import { nanoid } from 'nanoid';
import type { RootState } from './store.ts';

export interface NotificationsState {
  toasts: ToastItem[];
}

const MAX_TOASTS = 4;
const initialState: NotificationsState = { toasts: [] };

/** The notifications slice. @example dispatch(addToast({ title: 'Saved' })) */
export const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    addToast: {
      reducer: (state, action: PayloadAction<ToastItem>) => {
        state.toasts.push(action.payload);
        // Keep the list short; old toasts are dropped first.
        if (state.toasts.length > MAX_TOASTS) state.toasts.splice(0, state.toasts.length - MAX_TOASTS);
      },
      prepare: (toast: Omit<ToastItem, 'id'>) => ({ payload: { ...toast, id: nanoid(8) } }),
    },
    dismissToast: (state, action: PayloadAction<string>) => {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
  },
});

export const { addToast, dismissToast } = notificationsSlice.actions;
/** Current toasts. @example useAppSelector(selectToasts) */
export const selectToasts = (state: RootState) => state.notifications.toasts;

/**
 * WHAT   Redux slice for feature flags.
 * WHY    Flags decide what the nav and routes show. They are global and rarely change.
 * TOPIC  Redux Toolkit; feature flags; optimistic update with rollback.
 * HOW    `fetchFlags` loads all flags. `updateFlag` changes one: the reducer flips it at once
 *        (optimistic), and flips it back if the server refuses (e.g. 403 for non-admins).
 * TRADE-OFF  Optimistic updates feel instant but need a rollback path and can flicker on failure.
 * SAY IT "Apply the change now, remember the old value, and roll back if the server says no."
 * SEE    apps/portal/src/app/guards/RequireFlag.tsx, learn/state/optimistic-updates
 */
import { createSlice } from '@reduxjs/toolkit';
import { FeatureFlagListSchema, FeatureFlagSchema, type FeatureFlag, type FlagKey } from '@atlas/domain';
import { toApiError } from '@/shared/api/api-exception.ts';
import { createAppAsyncThunk } from './thunk.ts';
import type { RootState } from './store.ts';

export interface FlagsState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  items: FeatureFlag[];
}

const initialState: FlagsState = { status: 'idle', items: [] };

/** Loads all flags. @example dispatch(fetchFlags()) */
export const fetchFlags = createAppAsyncThunk<FeatureFlag[]>(
  'flags/fetch',
  async (_arg, { extra, signal, rejectWithValue }) => {
    try {
      return await extra.http.get('/flags', FeatureFlagListSchema, { signal });
    } catch (error) {
      return rejectWithValue(toApiError(error));
    }
  },
);

/** Turns a flag on or off (admins only). @example dispatch(updateFlag({ key: 'copilot', enabled: false })) */
export const updateFlag = createAppAsyncThunk(
  'flags/update',
  async ({ key, enabled }: { key: FlagKey; enabled: boolean }, { extra, rejectWithValue }) => {
    try {
      return await extra.http.patch(`/flags/${key}`, { enabled }, FeatureFlagSchema);
    } catch (error) {
      return rejectWithValue(toApiError(error));
    }
  },
);

/** The flags slice. @example flagsSlice.reducer(state, action) */
export const flagsSlice = createSlice({
  name: 'flags',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchFlags.pending, (state) => {
        if (state.status !== 'ready') state.status = 'loading';
      })
      .addCase(fetchFlags.fulfilled, (_state, action) => ({ status: 'ready', items: action.payload }))
      .addCase(fetchFlags.rejected, (state) => {
        state.status = 'error';
      })
      .addCase(updateFlag.pending, (state, action) => {
        const flag = state.items.find((f) => f.key === action.meta.arg.key);
        if (flag) flag.enabled = action.meta.arg.enabled;
      })
      .addCase(updateFlag.rejected, (state, action) => {
        // Roll back the optimistic change.
        const flag = state.items.find((f) => f.key === action.meta.arg.key);
        if (flag) flag.enabled = !action.meta.arg.enabled;
      });
  },
});

/** Load status of the flags. @example useAppSelector(selectFlagsStatus) */
export const selectFlagsStatus = (state: RootState) => state.flags.status;
/** All flags. @example useAppSelector(selectFlags) */
export const selectFlags = (state: RootState) => state.flags.items;
/** True when the flag exists and is on. @example useAppSelector((s) => selectFlagEnabled(s, 'copilot')) */
export const selectFlagEnabled = (state: RootState, key: FlagKey): boolean =>
  state.flags.items.some((flag) => flag.key === key && flag.enabled);

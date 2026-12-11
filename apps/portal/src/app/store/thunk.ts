/**
 * WHAT   `createAppAsyncThunk`: createAsyncThunk pre-typed with our state, dispatch, extra
 *        argument and reject value.
 * WHY    Without this, every thunk repeats four generic types.
 * TOPIC  Redux Toolkit: `createAsyncThunk.withTypes`; dependency injection via `extra`.
 * HOW    The store passes `{ http }` as the thunk "extra argument". Thunks call
 *        `extra.http.get(...)`, never a global, so tests inject a client.
 *        Failures are returned with `rejectWithValue(apiError)`, so `action.payload` is typed.
 * SAY IT "Thunks receive their dependencies from the store, which keeps them testable."
 * SEE    apps/portal/src/app/store/session-slice.ts
 * TRADE-OFF  Thunks are simple; sagas or RTK Query handle complex flows better but add concepts.
 */
import { createAsyncThunk } from '@reduxjs/toolkit';
import type { ApiError } from '@atlas/domain';
import type { HttpClient } from '@/shared/api/http-client.ts';
import type { AppDispatch, RootState } from './store.ts';

export interface ThunkExtra {
  http: HttpClient;
}

/**
 * createAsyncThunk with our types filled in.
 * @example
 * export const load = createAppAsyncThunk('x/load', async (id: string, { extra }) => extra.http.get(`/x/${id}`, XSchema));
 */
export const createAppAsyncThunk = createAsyncThunk.withTypes<{
  state: RootState;
  dispatch: AppDispatch;
  extra: ThunkExtra;
  rejectValue: ApiError;
}>();

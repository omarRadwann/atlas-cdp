/**
 * WHAT   Typed Redux hooks and small permission / flag hooks for components.
 * WHY    `useSelector` does not know our state type. Pre-typed hooks remove repeated generics,
 *        and `useHasPermission` hides how permissions are stored.
 * TOPIC  Redux Toolkit typed hooks (`withTypes`); selector granularity.
 * HOW    Each hook selects the smallest value it needs (a boolean), so a component
 *        re-renders only when that value changes.
 * SAY IT "Select the smallest value you need; a boolean selector re-renders far less than the whole slice."
 * SEE    apps/portal/src/app/guards/RequirePermission.tsx
 * TRADE-OFF  Many tiny hooks mean more imports, but each one documents intent and limits re-renders.
 */
import type { FlagKey, Permission } from '@atlas/domain';
import { hasPermission } from '@atlas/domain';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { selectFlagEnabled } from './flags-slice.ts';
import type { AppDispatch, AppStore, RootState } from './store.ts';

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<AppStore>();

/**
 * True when the signed-in user has the permission.
 * @example const canSeePii = useHasPermission('pii:read');
 */
export function useHasPermission(permission: Permission): boolean {
  return useAppSelector((state) => hasPermission(state.session.permissions, permission));
}

/**
 * True when the feature flag is on.
 * @example const copilotOn = useFlag('copilot');
 */
export function useFlag(key: FlagKey): boolean {
  return useAppSelector((state) => selectFlagEnabled(state, key));
}

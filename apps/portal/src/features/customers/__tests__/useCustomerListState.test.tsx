/**
 * WHAT   Tests for the URL-state hook of the customer list: parsing, serialising, the
 *        "reset to page 1" rule, and push vs replace in the browser history.
 * WHY    URL state is the list's source of truth. A parsing bug breaks shared links; a history
 *        bug breaks the back button.
 * TOPIC  Testing pure functions, and a hook rendered as a route element of a memory router.
 */
import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIST_STATE,
  applyListPatch,
  parseCustomerListSearch,
  serializeCustomerListState,
  useCustomerListState,
} from '../hooks/useCustomerListState.ts';

describe('parseCustomerListSearch', () => {
  it('reads every field', () => {
    const state = parseCustomerListSearch(
      new URLSearchParams('q=aisha&city=Doha&tier=gold&sort=-lifetimeValue&page=3&size=25&view=infinite'),
    );
    expect(state).toEqual({
      search: 'aisha',
      city: 'Doha',
      tier: 'gold',
      sort: '-lifetimeValue',
      page: 3,
      pageSize: 25,
      view: 'infinite',
    });
  });

  it('falls back per field instead of failing the whole URL', () => {
    const state = parseCustomerListSearch(new URLSearchParams('tier=diamond&page=banana&size=7&sort=email&city=Doha'));
    expect(state).toEqual({ ...DEFAULT_LIST_STATE, city: 'Doha' });
  });
});

describe('serializeCustomerListState', () => {
  it('omits defaults, so the plain list has a clean URL', () => {
    expect(serializeCustomerListState(DEFAULT_LIST_STATE).toString()).toBe('');
    expect(serializeCustomerListState({ ...DEFAULT_LIST_STATE, tier: 'gold', page: 2 }).toString()).toBe(
      'tier=gold&page=2',
    );
  });

  it('round-trips through parse', () => {
    const state = { ...DEFAULT_LIST_STATE, search: 'omar', sort: '-name' as const, pageSize: 100 as const, page: 4 };
    expect(parseCustomerListSearch(serializeCustomerListState(state))).toEqual(state);
  });
});

describe('applyListPatch', () => {
  it('keeps the page when only the page changes, resets it otherwise', () => {
    const state = { ...DEFAULT_LIST_STATE, page: 5 };
    expect(applyListPatch(state, { page: 6 }).page).toBe(6);
    expect(applyListPatch(state, { tier: 'gold' }).page).toBe(1);
    expect(applyListPatch(state, { sort: '-name' }).page).toBe(1);
  });
});

describe('useCustomerListState', () => {
  type HookResult = ReturnType<typeof useCustomerListState>;

  /** Renders the hook as a route element, so it runs inside a real (memory) router. */
  function setup(initial: string) {
    const probe: { current: HookResult | null } = { current: null };
    function Probe() {
      probe.current = useCustomerListState();
      return null;
    }
    const router = createMemoryRouter([{ path: '/customers', element: <Probe /> }], { initialEntries: [initial] });
    render(<RouterProvider router={router} />);
    const hook = (): HookResult => {
      if (!probe.current) throw new Error('hook did not render');
      return probe.current;
    };
    return { router, hook };
  }

  it('writes changes to the URL and supports the back button', async () => {
    const { router, hook } = setup('/customers?page=3');
    expect(hook()[0].page).toBe(3);

    act(() => {
      hook()[1]({ tier: 'gold' });
    });
    expect(router.state.location.search).toBe('?tier=gold');
    expect(hook()[0].page).toBe(1);

    await act(async () => {
      await router.navigate(-1);
    });
    expect(router.state.location.search).toBe('?page=3');
    expect(hook()[0].tier).toBe('');
  });

  it('replaces the history entry while typing', () => {
    const { router, hook } = setup('/customers');
    act(() => {
      hook()[1]({ search: 'ai' }, { replace: true });
    });
    act(() => {
      hook()[1]({ search: 'aisha' }, { replace: true });
    });
    expect(router.state.location.search).toBe('?q=aisha');
    expect(router.state.historyAction).toBe('REPLACE');
  });
});

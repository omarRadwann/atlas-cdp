/**
 * WHAT   Integration tests of the shell: sign-in, role-based navigation, guards, RTL, registry.
 * WHY    These are the Stage 1 acceptance checks, automated.
 * TOPIC  Integration testing with the real router, store and mock back end.
 */
import { server } from '@atlas/mock-server/node';
import { act, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BRAND_COLOR } from '@atlas/ui';
import { updateFlag } from './store/flags-slice.ts';
import { setBrandColor } from './store/preferences-slice.ts';
import { restoreSession, TOKEN_STORAGE_KEY } from './store/session-slice.ts';
import { renderWithProviders } from '@/shared/test/render.tsx';
import { collectFeatures, features } from './features/registry.ts';
import { buildResources } from './i18n/i18n.ts';

describe('shell', () => {
  it('sends a signed-out user to sign-in and back after signing in', async () => {
    const { user, router } = await renderWithProviders({ route: '/segments' });
    expect(await screen.findByRole('heading', { name: 'Sign in to Atlas' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Marketer' }));
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Segments' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/segments');
  });

  it('shows only the products a viewer may use', async () => {
    await renderWithProviders({ role: 'viewer' });
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Customers' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Pipelines' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Co-pilot' })).not.toBeInTheDocument();
  });

  it('shows every product to an admin', async () => {
    await renderWithProviders({ role: 'admin' });
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    for (const name of [
      'Customers',
      'Identity graph',
      'Segments',
      'Pipelines',
      'Live dashboard',
      'Co-pilot',
      'Learn',
    ]) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('blocks a direct visit without permission', async () => {
    await renderWithProviders({ role: 'viewer', route: '/pipelines' });
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeInTheDocument();
  });

  it('shows a 404 for an unknown address', async () => {
    await renderWithProviders({ role: 'viewer', route: '/nowhere' });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('flips the layout to right-to-left in Arabic', async () => {
    const { user } = await renderWithProviders({ role: 'admin' });
    await user.click(await screen.findByRole('button', { name: /^Language/ }));
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(await screen.findByRole('navigation', { name: 'التنقل الرئيسي' })).toBeInTheDocument();
  });

  it('shows a full-page error with Retry when the session check fails with a 500', async () => {
    const { user, context } = await renderWithProviders({ role: 'analyst', route: '/' });
    await screen.findByRole('navigation', { name: 'Main navigation' });
    server.use(
      http.get('*/api/session', () => HttpResponse.json({ code: 'injected', message: 'Boom' }, { status: 500 }), {
        once: true,
      }),
    );
    await act(async () => {
      await context.store.dispatch(restoreSession());
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not check your session');
    expect(screen.queryByRole('heading', { name: 'Sign in to Atlas' })).not.toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(context.store.getState().session.status).toBe('authenticated');
  });

  it('the brand-theming flag shows the picker and applies the saved colour only while on', async () => {
    const { context } = await renderWithProviders({ role: 'admin' });
    expect(await screen.findByRole('button', { name: 'Brand colour' })).toBeInTheDocument();
    act(() => {
      context.store.dispatch(setBrandColor('#be123c'));
    });
    const brand = () => document.documentElement.style.getPropertyValue('--brand');
    expect(brand()).toBe('#be123c');

    await act(async () => {
      await context.store.dispatch(updateFlag({ key: 'brand-theming', enabled: false }));
    });
    expect(screen.queryByRole('button', { name: 'Brand colour' })).not.toBeInTheDocument();
    expect(brand()).toBe(DEFAULT_BRAND_COLOR);
    // The saved choice is kept, so turning the flag on again brings it back.
    expect(context.store.getState().preferences.brandColor).toBe('#be123c');

    await act(async () => {
      await context.store.dispatch(updateFlag({ key: 'brand-theming', enabled: true }));
    });
    expect(await screen.findByRole('button', { name: 'Brand colour' })).toBeInTheDocument();
    expect(brand()).toBe('#be123c');
  });

  it('translates the theme menu, density included, in Arabic', async () => {
    const { user } = await renderWithProviders({ role: 'admin', language: 'ar' });
    await user.click(await screen.findByRole('button', { name: 'المظهر' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('الكثافة')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitemradio', { name: 'مريحة' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitemradio', { name: 'مضغوطة' })).toBeInTheDocument();
    expect(within(menu).queryByText('Density')).not.toBeInTheDocument();
  });

  it('shows the generic error toast title in the current language', async () => {
    const { context } = await renderWithProviders({ role: 'marketer', language: 'ar' });
    await screen.findByRole('navigation', { name: 'التنقل الرئيسي' });
    await act(async () => {
      // A marketer may not change flags: the server answers 403 and the listener shows a toast.
      await context.store.dispatch(updateFlag({ key: 'copilot', enabled: false }));
    });
    expect(context.store.getState().notifications.toasts[0]?.title).toBe('حدث خطأ ما');
  });

  it('shows the mock data badge', async () => {
    await renderWithProviders({ role: 'viewer' });
    expect((await screen.findAllByText('Mock data, served in your browser')).length).toBeGreaterThan(0);
  });
});

describe('feature registry', () => {
  it('finds the seven Stage 1 features in nav order', () => {
    expect(features.map((f) => f.id)).toEqual([
      'customers',
      'identity-graph',
      'segments',
      'pipelines',
      'live-dashboard',
      'copilot',
      'learn',
    ]);
  });
  it('rejects a manifest whose id does not match its folder', () => {
    const first = features[0];
    if (!first) throw new Error('no features');
    expect(() => collectFeatures({ '../../features/other/index.ts': { feature: first } })).toThrow(
      /must match its folder/,
    );
  });
});

describe('i18n', () => {
  it('has the same keys in English and Arabic for every namespace', () => {
    const resources = buildResources();
    const keys = (value: unknown, prefix = ''): string[] =>
      typeof value === 'object' && value !== null
        ? Object.entries(value).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
        : [prefix];
    const en = resources.en ?? {};
    const ar = resources.ar ?? {};
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    for (const ns of Object.keys(en)) expect(keys(ar[ns]).sort()).toEqual(keys(en[ns]).sort());
  });
});

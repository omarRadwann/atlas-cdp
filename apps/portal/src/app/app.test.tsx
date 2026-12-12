/**
 * WHAT   Integration tests of the shell: sign-in, role-based navigation, guards, RTL, registry.
 * WHY    These are the Stage 1 acceptance checks, automated.
 * TOPIC  Integration testing with the real router, store and mock back end.
 */
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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

/**
 * WHAT   Tests for the z-index layer scale: floating layers sit above the modal, and a Select
 *        opened inside a Dialog uses the popover layer.
 * WHY    A real bug: the Select list used a "dropdown" layer (40) below the dialog overlay (50),
 *        so in the Merge dialog the options opened behind the overlay and could not be clicked.
 * TOPIC  Design tokens: one ordered z-index scale; portals and stacking.
 * HOW    1. Read tokens.css as text and check the order of the layer numbers.
 *        2. Open a Select inside an open Dialog and check the list uses `--z-popover`.
 *        jsdom does not compute CSS layers, so we check the token values and the class, and the
 *        Playwright identity graph spec clicks a real option inside the real dialog.
 * TRADE-OFF  Checking a class name is a small implementation detail; it is the cheapest way to
 *        guard the rule without a real browser.
 * SAY IT "Portaled popovers, menus and selects live above the modal layer, because they are often
 *        opened from inside a dialog."
 * SEE    packages/ui/src/styles/tokens.css, packages/ui/src/components/select.tsx, apps/portal/e2e/identity-graph.spec.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/dialog.tsx';
import { Select } from '../components/select.tsx';

// WHY fs and not `?raw`: Vitest does not process CSS by default, so a CSS import is empty in tests.
const tokens = readFileSync(join(import.meta.dirname, 'tokens.css'), 'utf8');

function layer(name: string): number {
  const match = new RegExp(`--z-${name}:\\s*(\\d+);`).exec(tokens);
  if (!match?.[1]) throw new Error(`Missing token --z-${name}`);
  return Number(match[1]);
}

describe('z-index layer scale', () => {
  it('orders the layers: sticky < overlay < modal < popover < toast < tooltip', () => {
    const order = ['sticky', 'overlay', 'modal', 'popover', 'toast', 'tooltip'].map(layer);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
  });

  it('opens a Select inside a Dialog on the popover layer', async () => {
    const user = userEvent.setup();
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Merge</DialogTitle>
          <DialogDescription>Pick a person.</DialogDescription>
          <Select
            aria-label="Person"
            defaultValue="a"
            options={[
              { value: 'a', label: 'Person A' },
              { value: 'b', label: 'Person B' },
            ]}
          />
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole('combobox', { name: 'Person' }));
    const list = await screen.findByRole('listbox');
    // The list is portaled to <body>, so its own class decides its layer.
    expect(list.closest('[class*="z-(--z-popover)"]')).not.toBeNull();
    expect(layer('popover')).toBeGreaterThan(layer('overlay'));
  });
});

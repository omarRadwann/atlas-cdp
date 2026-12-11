/**
 * WHAT   Stories for layout helpers: Card, Separator, ScrollArea, Kbd, VisuallyHidden, and the colour tokens.
 * TOPIC  Storybook: design tokens as a living palette.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/card.tsx';
import { Input } from '../components/input.tsx';
import { Kbd } from '../components/kbd.tsx';
import { ScrollArea } from '../components/scroll-area.tsx';
import { Separator } from '../components/separator.tsx';
import { VisuallyHidden } from '../components/visually-hidden.tsx';
import { applyBrandColor, DEFAULT_BRAND_COLOR } from '../theme/brand.ts';

const meta = { title: 'Foundations/Layout and tokens' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const CardStory: Story = {
  name: 'Card',
  render: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>Segments</CardTitle>
        <CardDescription>Build audiences with AND/OR rules.</CardDescription>
      </CardHeader>
      <CardContent>
        <Separator className="mb-3" />
        Press <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> to open the command palette.
        <VisuallyHidden>Only screen readers read this sentence.</VisuallyHidden>
      </CardContent>
    </Card>
  ),
};
export const ScrollAreaStory: Story = {
  name: 'ScrollArea',
  render: () => (
    <ScrollArea className="h-40 w-64 rounded-md border" aria-label="Event list">
      <ul className="p-3 text-sm">
        {Array.from({ length: 30 }, (_, i) => (
          <li key={i}>Event {i + 1}</li>
        ))}
      </ul>
    </ScrollArea>
  ),
};
export const Tokens: Story = {
  render: function Render() {
    const [brand, setBrand] = useState(DEFAULT_BRAND_COLOR);
    const roles = [
      'background',
      'surface',
      'muted',
      'primary',
      'primary-soft',
      'danger',
      'success',
      'warning',
      'border',
    ];
    return (
      <div className="grid gap-3">
        <label htmlFor="story-brand" className="flex items-center gap-2 text-sm">
          Brand colour
          <Input
            id="story-brand"
            type="color"
            className="h-9 w-16 p-1"
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              applyBrandColor(e.target.value);
            }}
          />
        </label>
        <div className="grid grid-cols-3 gap-2">
          {roles.map((role) => (
            <div key={role} className="rounded-md border p-2 text-xs">
              <div className="mb-1 h-8 rounded" style={{ background: `var(--${role})` }} />
              --{role}
            </div>
          ))}
        </div>
      </div>
    );
  },
};

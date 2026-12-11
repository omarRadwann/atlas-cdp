/**
 * WHAT   Stories for Button and IconButton: every variant, size and state.
 * TOPIC  Storybook: Component Story Format (CSF 3) with `args`.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ArrowRight, Plus, X } from 'lucide-react';
import { Button } from '../components/button.tsx';
import { IconButton } from '../components/icon-button.tsx';

const meta = {
  title: 'Primitives/Button',
  component: Button,
  args: { children: 'Save changes' },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};
export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {(['primary', 'secondary', 'outline', 'ghost', 'danger', 'link'] as const).map((v) => (
        <Button key={v} variant={v}>
          {v}
        </Button>
      ))}
    </div>
  ),
};
export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Button size="sm">Small</Button>
      <Button size="md">Medium</Button>
      <Button size="lg">Large</Button>
    </div>
  ),
};
export const Loading: Story = { args: { loading: true } };
export const Disabled: Story = { args: { disabled: true } };
export const WithIcon: Story = {
  render: () => (
    <Button>
      <Plus aria-hidden /> New segment
    </Button>
  ),
};
export const IconButtons: Story = {
  render: () => (
    <div className="flex gap-2">
      <IconButton label="Close" icon={<X />} />
      <IconButton label="Next" icon={<ArrowRight />} mirrorInRtl variant="outline" />
    </div>
  ),
};

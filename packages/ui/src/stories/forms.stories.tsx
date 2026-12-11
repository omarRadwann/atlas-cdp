/**
 * WHAT   Stories for form primitives: Input, Textarea, Select, Combobox, Checkbox, Switch,
 *        RadioGroup, Label and FormField (with hint and error states).
 * TOPIC  Storybook: one story per component and state.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Checkbox } from '../components/checkbox.tsx';
import { Combobox } from '../components/combobox.tsx';
import { FormField } from '../components/form-field.tsx';
import { Input } from '../components/input.tsx';
import { Label } from '../components/label.tsx';
import { RadioGroup, RadioGroupItem } from '../components/radio-group.tsx';
import { Select } from '../components/select.tsx';
import { Switch } from '../components/switch.tsx';
import { Textarea } from '../components/textarea.tsx';

const meta = { title: 'Primitives/Forms' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const cities = [
  { value: 'dubai', label: 'Dubai' },
  { value: 'riyadh', label: 'Riyadh' },
  { value: 'doha', label: 'Doha' },
] as const;
type City = (typeof cities)[number]['value'];

export const TextInput: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="s-name">Name</Label>
      <Input id="s-name" placeholder="Aisha" />
      <Input aria-label="Disabled" disabled value="Read only" readOnly />
    </div>
  ),
};
export const TextArea: Story = {
  render: () => <Textarea aria-label="Notes" placeholder="Notes" className="max-w-sm" />,
};
export const FieldWithError: Story = {
  render: () => (
    <FormField label="Segment name" hint="Shown to your team" error="Name is required" required className="max-w-sm">
      {(p) => <Input {...p} />}
    </FormField>
  ),
};
export const SelectBox: Story = {
  render: function Render() {
    const [city, setCity] = useState<City>('dubai');
    return (
      <Select<City> aria-label="City" options={cities} value={city} onValueChange={setCity} className="max-w-xs" />
    );
  },
};
export const ComboboxBox: Story = {
  render: function Render() {
    const [city, setCity] = useState<City | null>(null);
    return (
      <Combobox<City> aria-label="City" options={cities} value={city} onValueChange={setCity} className="max-w-xs" />
    );
  },
};
export const Toggles: Story = {
  render: () => (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <Checkbox id="s-c1" defaultChecked /> <Label htmlFor="s-c1">Checked</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="s-c2" checked="indeterminate" /> <Label htmlFor="s-c2">Indeterminate</Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="s-sw" defaultChecked /> <Label htmlFor="s-sw">Email consent</Label>
      </div>
      <RadioGroup defaultValue="admin" aria-label="Role">
        {['admin', 'viewer'].map((r) => (
          <div key={r} className="flex items-center gap-2">
            <RadioGroupItem value={r} id={`s-r-${r}`} /> <Label htmlFor={`s-r-${r}`}>{r}</Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  ),
};

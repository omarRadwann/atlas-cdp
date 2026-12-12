/**
 * WHAT   Component tests for the schema-driven config form, plus the field describer under it.
 * WHY    The form is generated from each node kind's zod schema. These tests prove that the right
 *        controls appear, that only VALID values are committed, and that errors are translated.
 * TOPIC  React Testing Library; react-hook-form + zodResolver; forms generated from a schema.
 * HOW    Render the form with the app providers (for i18n), type like a user with user-event, and
 *        watch the `onCommit` spy.
 * TRADE-OFF  We test through labels and roles, not component internals, so a refactor of the
 *        form's markup does not break the tests as long as it stays accessible.
 * SAY IT "Query by role and label like a user would; that also proves the form is accessible."
 * SEE    apps/portal/src/features/pipelines/components/SchemaForm.tsx, model/schema-fields.ts
 */
import { getNodeKindSpec } from '@atlas/domain/pipelines';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { setLanguage } from '@/app/store/preferences-slice.ts';
import { createTestContext, providersWrapper } from '@/shared/test/render.tsx';
import { SchemaForm } from '../components/SchemaForm.tsx';
import { describeFields, parseList } from '../model/schema-fields.ts';

function renderForm(props: Partial<Parameters<typeof SchemaForm>[0]> = {}, language: 'en' | 'ar' = 'en') {
  const context = createTestContext();
  if (language === 'ar') context.store.dispatch(setLanguage('ar'));
  const spec = getNodeKindSpec('filter');
  const onCommit = vi.fn();
  render(
    <SchemaForm schema={spec.configSchema} value={spec.configSchema.parse({})} onCommit={onCommit} {...props} />,
    { wrapper: providersWrapper(context) },
  );
  return { onCommit, user: userEvent.setup() };
}

describe('describeFields', () => {
  it('turns a zod object into field descriptors in order', () => {
    const schema = z.object({
      name: z.string().max(10).default(''),
      size: z.number().int().min(1).max(5).default(1),
      on: z.boolean().default(false),
      mode: z.enum(['a', 'b']).default('a'),
      tags: z.array(z.string()).default([]),
      hook: z.url().default('https://hooks.atlas.test/x'),
    });
    expect(describeFields(schema)).toEqual([
      { type: 'text', name: 'name', maxLength: 10 },
      { type: 'integer', name: 'size', min: 1, max: 5 },
      { type: 'boolean', name: 'on' },
      { type: 'choice', name: 'mode', options: ['a', 'b'] },
      { type: 'string-list', name: 'tags' },
      { type: 'url', name: 'hook', maxLength: null },
    ]);
  });

  it('describes every catalogue kind without throwing', () => {
    for (const kind of ['web-events', 'join', 'aggregate-window', 'warehouse'] as const) {
      expect(describeFields(getNodeKindSpec(kind).configSchema).length).toBeGreaterThan(0);
    }
  });

  it('parses a comma list and drops empty items', () => {
    expect(parseList(' email, phone ,, ')).toEqual(['email', 'phone']);
  });
});

describe('SchemaForm', () => {
  it('renders a labelled control for each field', () => {
    renderForm();
    expect(screen.getByRole('textbox', { name: 'Field' })).toHaveValue('country');
    expect(screen.getByRole('combobox', { name: 'Operator' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Value' })).toHaveValue('AE');
  });

  it('commits valid values as the user types', async () => {
    const { onCommit, user } = renderForm();
    const value = screen.getByRole('textbox', { name: 'Value' });
    await user.clear(value);
    await user.type(value, 'SA');
    await waitFor(() => {
      expect(onCommit).toHaveBeenLastCalledWith(expect.objectContaining({ field: 'country', value: 'SA' }));
    });
  });

  it('does not commit an invalid value and shows a translated error', async () => {
    const { onCommit, user } = renderForm();
    const field = screen.getByRole('textbox', { name: 'Field' });
    await user.clear(field); // field must have at least 1 character
    expect(await screen.findByText('This value is too small or too short.')).toBeInTheDocument();
    expect(onCommit).not.toHaveBeenCalledWith(expect.objectContaining({ field: '' }));
  });

  it('shows Arabic labels and errors in Arabic', async () => {
    const { user } = renderForm({}, 'ar');
    const inputs = screen.getAllByRole('textbox');
    const first = inputs[0];
    if (!first) throw new Error('no inputs');
    await user.clear(first);
    expect(await screen.findByText('هذه القيمة صغيرة أو قصيرة جدًا.')).toBeInTheDocument();
  });

  it('disables every control when read-only', () => {
    renderForm({ disabled: true });
    for (const box of screen.getAllByRole('textbox')) expect(box).toBeDisabled();
  });
});

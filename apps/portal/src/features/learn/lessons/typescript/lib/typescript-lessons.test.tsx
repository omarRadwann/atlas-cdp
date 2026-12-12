/**
 * WHAT   Smoke tests for the Advanced TypeScript track: every lesson's explanation and demo render
 *        without throwing, and a few demos react to input.
 * TOPIC  Component testing with React Testing Library.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Lesson, LessonModule } from '../../../types.ts';

const modules = import.meta.glob<LessonModule>('../*.lesson.tsx', { eager: true });
const lessons: Lesson[] = Object.values(modules).map((m) => m.default);

describe('typescript track', () => {
  it('has ten lessons with demos, questions and source links', () => {
    expect(lessons).toHaveLength(10);
    for (const lesson of lessons) {
      expect(lesson.track).toBe('typescript');
      expect(lesson.questions.length).toBeGreaterThanOrEqual(3);
      expect(lesson.sourceLinks.length).toBeGreaterThan(0);
      expect(lesson.sayIt).toBeTruthy();
    }
  });

  it.each(lessons.map((l) => [l.id, l] as const))('%s renders its explanation and demo', (_id, lesson) => {
    const { explanation: Explanation, demo: Demo } = lesson;
    const { unmount } = render(
      <>
        <Explanation />
        <Demo />
      </>,
    );
    unmount();
  });

  it('branded types: a segment id is rejected by makeCustomerId', async () => {
    const lesson = lessons.find((l) => l.id === 'typescript/branded-types');
    if (!lesson) throw new Error('missing lesson');
    const Demo = lesson.demo;
    render(<Demo />);
    const input = screen.getByLabelText('raw: string');
    await userEvent.clear(input);
    await userEvent.type(input, 'seg_7');
    expect(screen.getByText(/Rejected at the door/)).toBeInTheDocument();
  });

  it('conditional types: the step list reveals steps one by one', async () => {
    const lesson = lessons.find((l) => l.id === 'typescript/conditional-types-and-infer');
    if (!lesson) throw new Error('missing lesson');
    const Demo = lesson.demo;
    render(<Demo />);
    expect(screen.getAllByText(/^Step \d+ of/)).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getAllByText(/^Step \d+ of/).length).toBeGreaterThan(1);
  });
});

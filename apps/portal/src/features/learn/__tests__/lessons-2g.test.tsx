/**
 * WHAT   Tests for every 2G lesson (state, performance, patterns, SOLID, testing, real-time).
 * WHY    A lesson without a working demo is not a lesson. These tests prove each one renders,
 *        follows the lesson rules, and that the track has the required coverage.
 * TOPIC  Testing: data-driven tests over a glob; smoke-rendering many components.
 * HOW    The same `import.meta.glob` idea as the registry, limited to the 2G tracks.
 *        For each lesson: check the id, links, questions, then render the explanation and the
 *        demo and expect no crash. Coverage tests check one lesson per pattern row and per
 *        SOLID letter (ARCHITECTURE.md section 8).
 * TRADE-OFF  Smoke tests only prove "renders without throwing"; deep behaviour is checked by a
 *        few focused tests below, not for every demo.
 * SAY IT "A data-driven smoke test keeps forty lessons honest with one file."
 * SEE    apps/portal/src/features/learn/registry.ts
 */
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { LessonModule } from '../types.ts';

const modules = import.meta.glob<LessonModule>(
  [
    '../lessons/state/*.lesson.tsx',
    '../lessons/performance/*.lesson.tsx',
    '../lessons/patterns/*.lesson.tsx',
    '../lessons/solid/*.lesson.tsx',
    '../lessons/testing/*.lesson.tsx',
    '../lessons/realtime/*.lesson.tsx',
  ],
  { eager: true },
);
const lessons = Object.values(modules).map((m) => m.default);
const ids = new Set(lessons.map((l) => l.id));

afterEach(() => {
  cleanup();
});

describe('2G lessons: rules', () => {
  it.each(lessons.map((l) => [l.id, l] as const))('%s follows the lesson rules', (_id, lesson) => {
    expect(lesson.id.startsWith(`${lesson.track}/`)).toBe(true);
    expect(lesson.title.length).toBeGreaterThan(3);
    expect(lesson.summary.length).toBeGreaterThan(10);
    expect(lesson.sourceLinks.length).toBeGreaterThan(0);
    expect(lesson.questions.length).toBeGreaterThanOrEqual(3);
    // The "say it in the interview" line, shown by the lesson page.
    expect(lesson.sayIt?.length ?? 0).toBeGreaterThan(20);
    for (const q of lesson.questions) {
      expect(q.q.endsWith('?')).toBe(true);
      expect(q.a.length).toBeGreaterThan(80);
    }
  });

  it.each(lessons.map((l) => [l.id, l] as const))('%s renders its explanation and demo', (_id, lesson) => {
    const { explanation: Explanation, demo: Demo } = lesson;
    render(
      <>
        <Explanation />
        <Demo />
      </>,
    );
    // The demo frame is there, so the reader has something to change and observe.
    expect(screen.getAllByRole('region').length).toBeGreaterThan(0);
  });
});

describe('2G lessons: coverage', () => {
  it('has one lesson per pattern row in ARCHITECTURE.md section 8', () => {
    for (const slug of [
      'command',
      'strategy',
      'adapter',
      'observer',
      'factory-registry',
      'composite',
      'visitor',
      'state-machine',
      'repository',
      'compound-components',
      'headless-hooks',
      'provider-di',
    ]) {
      expect(ids, slug).toContain(`patterns/${slug}`);
    }
  });

  it('has one lesson per SOLID letter', () => {
    for (const slug of [
      'single-responsibility',
      'open-closed',
      'liskov',
      'interface-segregation',
      'dependency-inversion',
    ]) {
      expect(ids, slug).toContain(`solid/${slug}`);
    }
  });

  it('covers the minimum topics of the other tracks (TEACHING-STANDARD section 4)', () => {
    const expected = [
      'state/server-vs-client-state',
      'state/redux-toolkit',
      'state/zustand',
      'state/jotai',
      'state/url-state',
      'state/derived-state',
      'state/optimistic-updates',
      'performance/profiling',
      'performance/virtualization',
      'performance/code-splitting',
      'performance/web-workers',
      'performance/canvas-svg-dom',
      'performance/debounce-throttle-cancel',
      'testing/pyramid',
      'testing/rtl-queries',
      'testing/msw',
      'testing/async-and-sockets',
      'testing/playwright',
      'testing/axe',
      'realtime/transports',
      'realtime/batching',
      'realtime/ordering-and-gaps',
      'realtime/reconnect',
      'realtime/conflicts',
    ];
    for (const id of expected) expect(ids, id).toContain(id);
  });
});

describe('2G lessons: behaviour samples', () => {
  it('command demo: undo reverts an added node', async () => {
    const lesson = lessons.find((l) => l.id === 'patterns/command');
    if (!lesson) throw new Error('missing patterns/command');
    const Demo = lesson.demo;
    const user = userEvent.setup();
    render(<Demo />);
    const nodes = screen.getByRole('list', { name: 'Nodes' });
    expect(nodes.querySelectorAll(':scope > li')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Add node' }));
    expect(nodes.querySelectorAll(':scope > li')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(nodes.querySelectorAll(':scope > li')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(nodes.querySelectorAll(':scope > li')).toHaveLength(2);
  });
});

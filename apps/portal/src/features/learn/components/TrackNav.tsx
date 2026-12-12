/**
 * WHAT   The Learn sidebar: every track with its lessons, a done mark per lesson, and the
 *        active lesson highlighted. On small screens it folds behind a toggle button.
 * WHY    Readers jump between topics while they prepare; the whole map must be one click away.
 * TOPIC  Navigation landmarks; NavLink active state; disclosure pattern for small screens.
 * HOW    Lessons come from the registry (already sorted). `NavLink` sets `aria-current="page"`
 *        on the active lesson. Progress comes from `useProgress` (an external store), so ticking
 *        "Mark as done" on the lesson page updates this list at once.
 * TRADE-OFF  All tracks are always expanded: simple and searchable with Ctrl+F, but long.
 * SAY IT "NavLink gives aria-current for free, so the active link is announced, not just coloured."
 * SEE    apps/portal/src/features/learn/pages/LearnLayout.tsx
 */
import { Button, cn } from '@atlas/ui';
import { CheckCircle2, Circle, Menu } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { useProgress } from '../hooks/useProgress.ts';
import { lessonPath } from '../lib/lesson-utils.ts';
import { lessonsByTrack } from '../registry.ts';
import { TRACKS } from '../types.ts';

/**
 * The track and lesson navigation.
 * @example <TrackNav />
 */
export function TrackNav() {
  const { t } = useTranslation('learn');
  const { done } = useProgress();
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <nav aria-label={t('hub.tracksNav')} className="grid content-start gap-2">
      <Button
        variant="outline"
        className="justify-start lg:hidden"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        <Menu aria-hidden />
        {t('hub.toggleNav')}
      </Button>
      <div id={listId} className={cn('grid gap-4', !open && 'max-lg:hidden')}>
        <NavLink
          to="/learn"
          end
          className="rounded-md px-2 py-1 text-sm font-semibold hover:bg-muted aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-soft-foreground"
          onClick={() => setOpen(false)}
        >
          {t('hub.home')}
        </NavLink>
        <NavLink
          to="/learn/topics"
          className="rounded-md px-2 py-1 text-sm font-semibold hover:bg-muted aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-soft-foreground"
          onClick={() => setOpen(false)}
        >
          {t('topics.title')}
        </NavLink>
        {TRACKS.map((track) => {
          const lessons = lessonsByTrack(track);
          if (lessons.length === 0) return null;
          const finished = lessons.filter((lesson) => done.has(lesson.id)).length;
          return (
            <section key={track} aria-labelledby={`${listId}-${track}`} className="grid gap-1">
              <h2
                id={`${listId}-${track}`}
                className="flex items-center justify-between px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                <span>{t(`tracks.${track}`)}</span>
                <span className="font-normal normal-case">
                  {finished}/{lessons.length}
                </span>
              </h2>
              <ul className="grid gap-0.5">
                {lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <NavLink
                      to={lessonPath(lesson.id)}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted aria-[current=page]:bg-primary-soft aria-[current=page]:font-medium aria-[current=page]:text-primary-soft-foreground"
                    >
                      {done.has(lesson.id) ? (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                      ) : (
                        <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <span>
                        {lesson.title}
                        {done.has(lesson.id) ? <span className="sr-only"> ({t('hub.done')})</span> : null}
                      </span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </nav>
  );
}

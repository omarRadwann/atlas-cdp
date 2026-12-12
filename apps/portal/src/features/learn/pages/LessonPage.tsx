/**
 * WHAT   One lesson: title, explanation, "say it in the interview", the live demo, source links,
 *        practice questions, "mark as done", and previous/next links.
 * WHY    This is the page the reader spends most time on; every lesson gets the same frame.
 * TOPIC  Route params; resetting state with `key`; error boundaries and Suspense around a demo;
 *        focus management after client-side navigation.
 * HOW    The URL is /learn/:track/:slug, so the lesson id is `${track}/${slug}`.
 *        The light index says whether the lesson exists; the full lesson (its own chunk) is read
 *        with `use(loadLesson(id))` inside Suspense.
 *        `<Suspense key={lesson.id}>`: React Router keeps the SAME page component when only
 *        params change. Without the key, demo state from lesson A would leak into lesson B.
 *        The demo sits inside `DemoBoundary` (a crash stays inside the demo) and `Suspense`
 *        (some demos lazy-load heavy code such as React Flow).
 * TRADE-OFF  Lesson text is English only (a study course); the page chrome is translated and the
 *        lesson body is marked `lang="en" dir="ltr"` so screen readers and layout stay correct in Arabic.
 * SAY IT "Changing the key is the official way to reset a subtree's state."
 * SEE    apps/portal/src/features/learn/components/DemoBoundary.tsx, learn/react-internals/reconciliation-and-keys
 */
import { Badge, Button, Card, CardContent, EmptyState, Spinner, cn } from '@atlas/ui';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Languages, MessageSquareQuote } from 'lucide-react';
import { Suspense, use, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { DemoBoundary } from '../components/DemoBoundary.tsx';
import { Quiz } from '../components/Quiz.tsx';
import { SourceLink } from '../components/SourceLink.tsx';
import { useProgress } from '../hooks/useProgress.ts';
import { lessonPath, neighbours } from '../lib/lesson-utils.ts';
import { getLoadedLesson, lessons, loadLesson, prefetchLesson } from '../registry.ts';
import type { Lesson, LessonMeta } from '../types.ts';

/** The lesson route. @example { path: ':track/:slug', lazy: () => import('./pages/LessonPage.tsx') } */
export function Component() {
  const { t } = useTranslation('learn');
  const { track = '', slug = '' } = useParams();
  const lesson = lessons.find((item) => item.id === `${track}/${slug}`);

  if (!lesson) {
    return (
      <EmptyState
        title={t('lesson.notFound')}
        description={t('lesson.notFoundHint')}
        action={
          <Button asChild variant="outline">
            <Link to="/learn">{t('hub.home')}</Link>
          </Button>
        }
      />
    );
  }
  // PITFALL: without this key, moving from one lesson to the next keeps the old demo's state.
  // The Suspense boundary shows a spinner while this lesson's chunk downloads (first visit only).
  return (
    <Suspense key={lesson.id} fallback={<Spinner label={t('lesson.loading')} />}>
      <LoadedLesson id={lesson.id} />
    </Suspense>
  );
}

/**
 * Reads the full lesson with React 19 `use()`: it suspends until the lesson's chunk has loaded.
 * WHY `loadLesson` and not `import()` here: `use` needs the same promise on every render, and the
 * registry caches one promise per id.
 * WHY `getLoadedLesson` first: a lesson that is already loaded (for example prefetched as "next")
 * renders at once, with no suspend. Unlike other hooks, `use` may be called conditionally.
 */
function LoadedLesson({ id }: { id: string }) {
  const lesson = getLoadedLesson(id) ?? use(loadLesson(id));
  return <LessonView lesson={lesson} />;
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const { t, i18n } = useTranslation('learn');
  const { done, setDone } = useProgress();
  const heading = useRef<HTMLHeadingElement>(null);
  const { previous, next } = neighbours(lessons, lesson.id);
  const isDone = done.has(lesson.id);
  const Explanation = lesson.explanation;
  const Demo = lesson.demo;

  // After client-side navigation the focus would stay on the clicked link in the sidebar.
  // Moving it to the new heading tells screen reader users that the page changed.
  useEffect(() => {
    // preventScroll: the root <ScrollRestoration /> owns the scroll position.
    heading.current?.focus({ preventScroll: true });
  }, []);

  // Prefetch the neighbours' chunks while the reader reads, so Next and Previous open at once.
  const previousId = previous?.id;
  const nextId = next?.id;
  useEffect(() => {
    if (nextId) prefetchLesson(nextId);
    if (previousId) prefetchLesson(previousId);
  }, [previousId, nextId]);

  return (
    <article aria-labelledby="lesson-title" className="grid gap-6">
      <header className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">
            <span className="sr-only">{t('lesson.trackLabel')}: </span>
            {t(`tracks.${lesson.track}`)}
          </Badge>
          {isDone ? (
            <Badge tone="success">
              <CheckCircle2 aria-hidden className="size-3" />
              {t('lesson.markedDone')}
            </Badge>
          ) : null}
        </div>
        <h1 id="lesson-title" ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none" lang="en">
          {lesson.title}
        </h1>
        <p className="max-w-3xl text-muted-foreground" lang="en" dir="ltr">
          {lesson.summary}
        </p>
        {i18n.language === 'ar' ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Languages className="size-4" aria-hidden />
            {t('lesson.englishOnly')}
          </p>
        ) : null}
      </header>

      <div className="grid gap-6" lang="en" dir="ltr">
        <section aria-labelledby="lesson-explanation" className="grid gap-3">
          <h2 id="lesson-explanation" className="text-lg font-semibold">
            {t('lesson.explanation')}
          </h2>
          <div className="lesson-prose grid max-w-3xl gap-3 leading-7 [&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.9em] [&_h3]:mt-2 [&_h3]:font-semibold [&_li]:ms-5 [&_ol]:list-decimal [&_ul]:list-disc">
            <Explanation />
          </div>
        </section>

        {lesson.sayIt ? (
          <aside
            aria-labelledby="lesson-say-it"
            className="max-w-3xl rounded-lg border-s-4 border-primary bg-primary-soft p-4 text-primary-soft-foreground"
          >
            <h2 id="lesson-say-it" className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquareQuote className="size-4" aria-hidden />
              {t('lesson.sayIt')}
            </h2>
            <p className="mt-1 text-base">“{lesson.sayIt}”</p>
          </aside>
        ) : null}

        <section aria-labelledby="lesson-demo" className="grid gap-3">
          <h2 id="lesson-demo" className="text-lg font-semibold">
            {t('components.demo.title')}
          </h2>
          <Card className="border-primary/40">
            <CardContent className="pt-5">
              <DemoBoundary
                title={t('lesson.demoError')}
                description={t('lesson.demoErrorHint')}
                retryLabel={t('lesson.demoRetry')}
              >
                <Suspense fallback={<Spinner label={t('lesson.loadingDemo')} />}>
                  <Demo />
                </Suspense>
              </DemoBoundary>
            </CardContent>
          </Card>
        </section>

        {lesson.sourceLinks.length > 0 ? (
          <section aria-labelledby="lesson-sources" className="grid gap-2">
            <h2 id="lesson-sources" className="text-lg font-semibold">
              {t('lesson.sources')}
            </h2>
            <ul className="grid gap-2">
              {lesson.sourceLinks.map((link) => (
                <li key={link.path}>
                  <SourceLink path={link.path} note={link.note} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <Quiz questions={lesson.questions} />
      </div>

      <footer className="grid gap-4 border-t pt-4">
        <div>
          <Button
            variant={isDone ? 'secondary' : 'primary'}
            aria-pressed={isDone}
            onClick={() => setDone(lesson.id, !isDone)}
          >
            {isDone ? <CheckCircle2 aria-hidden /> : <Circle aria-hidden />}
            {isDone ? t('lesson.markedDone') : t('lesson.markDone')}
          </Button>
        </div>
        <nav aria-label={t('lesson.pager')} className="flex flex-wrap justify-between gap-2">
          {previous ? <NeighbourLink lesson={previous} direction="previous" label={t('lesson.previous')} /> : <span />}
          {next ? <NeighbourLink lesson={next} direction="next" label={t('lesson.next')} /> : null}
        </nav>
      </footer>
    </article>
  );
}

function NeighbourLink({
  lesson,
  direction,
  label,
}: {
  lesson: LessonMeta;
  direction: 'previous' | 'next';
  label: string;
}) {
  const Icon = direction === 'previous' ? ArrowLeft : ArrowRight;
  return (
    <Link
      to={lessonPath(lesson.id)}
      rel={direction === 'previous' ? 'prev' : 'next'}
      className={cn(
        'grid max-w-[48%] gap-0.5 rounded-md border px-3 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
        direction === 'next' && 'text-end',
      )}
    >
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {direction === 'previous' ? <Icon className="size-3 rtl:rotate-180" aria-hidden /> : null}
        {label}
        {direction === 'next' ? <Icon className="size-3 rtl:rotate-180" aria-hidden /> : null}
      </span>
      <span className="font-medium" lang="en">
        {lesson.title}
      </span>
    </Link>
  );
}

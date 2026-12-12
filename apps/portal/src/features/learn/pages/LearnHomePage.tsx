/**
 * WHAT   The Learn start page: intro, overall progress, a search box, and every track with its lessons.
 * WHY    The reader needs a map of all topics and a fast way to find one ("infer", "memo").
 * TOPIC  URL state for search (`?q=`); `useDeferredValue` to keep typing responsive.
 * HOW    The search text lives in the URL, so a search can be shared and survives reload and
 *        the back button. The list filters with the DEFERRED text: React first updates the
 *        input with the new text, then re-renders the list in the background.
 * TRADE-OFF  Replacing the URL on every keystroke adds history work; we use `replace: true` so
 *        the back button does not step through every letter.
 * SAY IT "Search text belongs in the URL; useDeferredValue keeps the input fast while the list catches up."
 * SEE    learn/react-internals/use-deferred-value, apps/portal/src/features/learn/lib/lesson-utils.ts
 */
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
} from '@atlas/ui';
import { CheckCircle2, Info, Search, X } from 'lucide-react';
import { useDeferredValue, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useProgress } from '../hooks/useProgress.ts';
import { lessonPath, searchLessons } from '../lib/lesson-utils.ts';
import { lessons } from '../registry.ts';
import { TRACKS } from '../types.ts';

/** The Learn home page. @example { index: true, lazy: () => import('./pages/LearnHomePage.tsx') } */
export function Component() {
  const { t } = useTranslation('learn');
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const deferredQuery = useDeferredValue(query);
  const { done } = useProgress();
  const searchId = useId();

  const results = searchLessons(lessons, deferredQuery);
  const doneCount = lessons.filter((lesson) => done.has(lesson.id)).length;
  const isStale = query !== deferredQuery;

  function setQuery(value: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }

  return (
    <section aria-labelledby="page-title" className="grid gap-6">
      <header className="grid gap-2">
        <h1 id="page-title" className="text-2xl font-semibold">
          {t('title')}
        </h1>
        <p className="max-w-3xl text-muted-foreground">{t('hub.intro')}</p>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Info className="size-4" aria-hidden />
          {t('hub.mockNote')}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={doneCount === lessons.length && lessons.length > 0 ? 'success' : 'primary'}>
            {t('hub.progress', { done: doneCount, total: lessons.length })}
          </Badge>
          {/* A native progress bar is announced by screen readers with its value. */}
          <progress
            className="h-2 w-48 overflow-hidden rounded-full accent-(--color-primary)"
            value={doneCount}
            max={Math.max(lessons.length, 1)}
            aria-label={t('hub.progress', { done: doneCount, total: lessons.length })}
          />
        </div>
      </header>

      <div className="grid max-w-xl gap-1.5">
        <Label htmlFor={searchId}>{t('hub.searchLabel')}</Label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('hub.searchPlaceholder')}
            className="ps-8 pe-9"
          />
          {query ? (
            <Button
              variant="ghost"
              size="icon"
              className="absolute end-0 top-0"
              aria-label={t('hub.clearSearch')}
              onClick={() => setQuery('')}
            >
              <X aria-hidden />
            </Button>
          ) : null}
        </div>
        {deferredQuery ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t('hub.resultsCount', { count: results.length })}
          </p>
        ) : null}
      </div>

      {results.length === 0 ? (
        <EmptyState title={t('hub.noResults', { query: deferredQuery })} description={t('hub.noResultsHint')} />
      ) : (
        // Dim the old list while React prepares the new one (stale-while-deferred).
        <div className="grid gap-6 transition-opacity" style={{ opacity: isStale ? 0.6 : 1 }}>
          {TRACKS.map((track) => {
            const trackLessons = results.filter((lesson) => lesson.track === track);
            if (trackLessons.length === 0) return null;
            return (
              <Card key={track}>
                <CardHeader>
                  <CardTitle as="h2" className="flex flex-wrap items-center gap-2">
                    {t(`tracks.${track}`)}
                    <Badge tone="outline">{t('hub.lessonCount', { count: trackLessons.length })}</Badge>
                  </CardTitle>
                  <CardDescription>{t(`trackDescriptions.${track}`)}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" lang="en">
                    {trackLessons.map((lesson) => (
                      <li key={lesson.id}>
                        <Link
                          to={lessonPath(lesson.id)}
                          className="grid h-full gap-1 rounded-md border p-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <span className="flex items-start justify-between gap-2 font-medium">
                            {lesson.title}
                            {done.has(lesson.id) ? (
                              <>
                                <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
                                <span className="sr-only">({t('hub.done')})</span>
                              </>
                            ) : null}
                          </span>
                          <span className="text-sm text-muted-foreground">{lesson.summary}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

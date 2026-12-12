/**
 * WHAT   The topics map page: one card per job-description line, with links to the Atlas
 *        screens, the source files on GitHub and the lessons.
 * WHY    It turns "I know X" into "open this screen, read this file, here is the lesson".
 * TOPIC  Data-driven UI; semantic lists and headings; mixed-language pages (lang and dir).
 * HOW    Reads TOPICS_MAP (plain data) and the lesson registry for titles. Each card is an
 *        <article> with an h2, so screen reader users can jump card to card by heading.
 *        The data text is English, so it is marked lang="en" dir="ltr" even in Arabic.
 * TRADE-OFF  No search or filter: eleven cards fit on one page, and Ctrl+F works.
 * SAY IT "The map is data plus a test, so a renamed file fails CI instead of breaking a link."
 * SEE    apps/portal/src/features/learn/topics-map.ts, apps/portal/src/features/learn/components/SourceLink.tsx
 */
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@atlas/ui';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { SourceLink } from '../components/SourceLink.tsx';
import { lessonPath } from '../lib/lesson-utils.ts';
import { lessons } from '../registry.ts';
import { TOPICS_MAP, type TopicEntry } from '../topics-map.ts';

const titleById = new Map(lessons.map((lesson) => [lesson.id, lesson.title]));

/** The topics map page. @example { path: 'topics', lazy: () => import('./pages/TopicsMapPage.tsx') } */
export function Component() {
  const { t, i18n } = useTranslation('learn');
  return (
    <section aria-labelledby="page-title" className="grid gap-6">
      <header className="grid gap-2">
        <h1 id="page-title" className="text-2xl font-semibold">
          {t('topics.title')}
        </h1>
        <p className="max-w-3xl text-muted-foreground">{t('topics.intro')}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="primary">{t('topics.count', { count: TOPICS_MAP.length })}</Badge>
          {i18n.language === 'ar' ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Languages className="size-4" aria-hidden />
              {t('lesson.englishOnly')}
            </p>
          ) : null}
        </div>
      </header>
      <div className="grid gap-4">
        {TOPICS_MAP.map((entry) => (
          <TopicCard key={entry.id} entry={entry} />
        ))}
      </div>
    </section>
  );
}

function TopicCard({ entry }: { entry: TopicEntry }) {
  const { t } = useTranslation('learn');
  const headingId = `topic-${entry.id}`;
  return (
    <article aria-labelledby={headingId}>
      <Card>
        <CardHeader>
          <CardTitle as="h2" id={headingId} lang="en" dir="ltr">
            {entry.line}
          </CardTitle>
          <p className="text-sm text-muted-foreground" lang="en" dir="ltr">
            {entry.summary}
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="grid content-start gap-1">
            <h3 className="text-sm font-semibold">{t('topics.screens')}</h3>
            {entry.screens.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('topics.none')}</p>
            ) : (
              <ul className="grid gap-1 text-sm">
                {entry.screens.map((screen) => (
                  <li key={screen.to} lang="en" dir="ltr">
                    <Link to={screen.to} className="text-primary underline-offset-4 hover:underline">
                      {screen.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid content-start gap-1">
            <h3 className="text-sm font-semibold">{t('topics.files')}</h3>
            <ul className="grid gap-1">
              {entry.files.map((path) => (
                <li key={path}>
                  <SourceLink path={path} />
                </li>
              ))}
            </ul>
          </div>
          <div className="grid content-start gap-1">
            <h3 className="text-sm font-semibold">{t('topics.lessons')}</h3>
            <ul className="grid gap-1 text-sm">
              {entry.lessons.map((id) => (
                <li key={id} lang="en" dir="ltr">
                  <Link to={lessonPath(id)} className="text-primary underline-offset-4 hover:underline">
                    {titleById.get(id) ?? id}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </article>
  );
}

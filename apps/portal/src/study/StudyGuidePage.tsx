/**
 * WHAT   The /study route ("Study guide"): every Study page in chapter order, every section open,
 *        ready to print or save as PDF.
 * WHY    Before the interview you may want the whole guide on paper or on a phone, away from the app.
 * TOPIC  Print CSS; lazy routes; reusing one component in two modes.
 * HOW    The page renders `PageSections` in 'print' mode for each StudyPage, plus the request
 *        notes. `study-print.css` (loaded with this lazy chunk) adds page breaks and prints link
 *        addresses; AppLayout hides its chrome with `print:hidden`.
 *        It is a shell route (any signed-in role), not a product feature: no sidebar entry.
 * TRADE-OFF  The browser's print engine makes the PDF; no PDF library ships to the client.
 * SAY IT "Print is just another media type: CSS decides what a PDF looks like."
 * SEE    apps/portal/src/study/components/PageSections.tsx, apps/portal/src/app/router.tsx
 */
import { Button } from '@atlas/ui';
import { Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '@/app/store/hooks.ts';
import type { StudyPage } from './content/types.ts';
import { PageSections } from './components/PageSections.tsx';
import { studyPages } from './study-content.ts';
import './study-print.css';

function RequestList({ page }: { page: StudyPage }) {
  const { t } = useTranslation();
  if (page.requests.length === 0) return null;
  return (
    <section className="study-section grid gap-2">
      <h3 className="text-base font-semibold">{t('study.sections.requests')}</h3>
      <ul className="grid gap-2 text-sm">
        {page.requests.map((note) => (
          <li key={`${note.method} ${note.path} ${note.when}`}>
            <code className="font-mono text-xs font-semibold">
              {note.method} {note.path}
            </code>{' '}
            — {note.when}
            <span className="block text-muted-foreground">
              {note.returns}. {note.explain}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The /study route component. @example { path: 'study', lazy: () => import('@/study/StudyGuidePage.tsx') } */
export function Component() {
  const { t } = useTranslation();
  const language = useAppSelector((state) => state.preferences.language);
  const contentLang = language === 'en' ? undefined : { lang: 'en', dir: 'ltr' as const };
  return (
    <div className="study-guide grid gap-6">
      <header className="grid gap-2">
        <h1 className="text-2xl font-semibold">{t('study.guide.title')}</h1>
        <p className="text-muted-foreground print:hidden">{t('study.guide.intro')}</p>
        <div className="print:hidden">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer aria-hidden />
            {t('study.guide.print')}
          </Button>
        </div>
        <nav aria-label={t('study.guide.contents')} className="print:hidden">
          <ol className="ms-5 grid list-decimal gap-0.5 text-sm" {...contentLang}>
            {studyPages.map((page) => (
              <li key={page.id}>
                <a href={`#study-${page.id}`} className="text-primary underline-offset-2 hover:underline">
                  {page.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </header>
      {studyPages.map((page) => (
        <article
          key={page.id}
          id={`study-${page.id}`}
          aria-labelledby={`study-${page.id}-title`}
          className="study-page grid gap-3 border-t pt-4"
          {...contentLang}
        >
          <h2 id={`study-${page.id}-title`} className="text-xl font-semibold">
            {page.chapter}. {page.title}
          </h2>
          <p>{page.summary}</p>
          <PageSections page={page} mode="print" afterTryIt={<RequestList page={page} />} />
          {page.sayIt.length > 0 ? (
            <section className="study-section grid gap-2">
              <h3 className="text-base font-semibold">{t('study.tabs.interview')}</h3>
              <dl className="grid gap-2 text-sm">
                {page.sayIt.map((card) => (
                  <div key={card.question}>
                    <dt className="font-medium">{card.question}</dt>
                    <dd className="text-muted-foreground">{card.answer}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </article>
      ))}
    </div>
  );
}

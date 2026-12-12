/**
 * WHAT   The "Interview" tab: flashcards from the page's "say it" questions, or from every page.
 * WHY    Saying an answer out loud before reading it is the fastest way to find gaps.
 * TOPIC  Accessible disclosure (button + aria-expanded + aria-controls); `aria-live` for the
 *        card counter; local state kept close to where it is used.
 * HOW    The question is always visible; the answer is in the DOM only after "Show answer".
 *        "Next" moves to the next card and hides the answer again. "All pages" drills every
 *        question of every page in chapter order. The parent keys this component by page id,
 *        so moving to another page starts at card 1.
 * TRADE-OFF  No spaced repetition or scoring; two days before an interview, a plain drill is enough.
 * SAY IT "A disclosure is a real button with aria-expanded, not a clickable div."
 * SEE    apps/portal/src/study/components/StudyPanel.tsx
 */
import { Button } from '@atlas/ui';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StudyPage } from '../content/types.ts';

type Mode = 'page' | 'all';

/**
 * Flashcards for one page or for all pages.
 * @example <InterviewTab key={page.id} page={page} pages={studyPages} />
 */
export function InterviewTab({ page, pages }: { page: StudyPage | null; pages: readonly StudyPage[] }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>(page && page.sayIt.length > 0 ? 'page' : 'all');
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const cards = useMemo(() => {
    const source = mode === 'page' && page ? [page] : pages;
    return source.flatMap((p) => p.sayIt.map((card) => ({ ...card, pageTitle: p.title })));
  }, [mode, page, pages]);

  const card = cards[index % Math.max(cards.length, 1)];

  const go = (delta: number) => {
    setRevealed(false);
    setIndex((i) => (i + delta + cards.length) % Math.max(cards.length, 1));
  };
  const changeMode = (next: Mode) => {
    setMode(next);
    setIndex(0);
    setRevealed(false);
  };

  return (
    <div className="grid gap-3">
      <div role="group" aria-label={t('study.interview.mode')} className="inline-flex w-fit rounded-md border p-0.5">
        {(['page', 'all'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => changeMode(value)}
            className={
              mode === value
                ? 'rounded-sm bg-primary px-2 py-0.5 text-xs text-primary-foreground'
                : 'rounded-sm px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted'
            }
          >
            {value === 'page' ? t('study.interview.modePage') : t('study.interview.modeAll')}
          </button>
        ))}
      </div>
      {card ? (
        <div className="grid gap-3 rounded-lg border p-3">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {t('study.interview.counter', { n: (index % cards.length) + 1, total: cards.length })}
            {mode === 'all' ? <span lang="en"> · {card.pageTitle}</span> : null}
          </p>
          <p className="font-medium" lang="en" dir="ltr">
            {card.question}
          </p>
          {revealed ? (
            <p id="study-answer" className="rounded-md bg-muted p-2 text-sm" lang="en" dir="ltr">
              {card.answer}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={revealed ? 'outline' : 'primary'}
              aria-expanded={revealed}
              aria-controls={revealed ? 'study-answer' : undefined}
              onClick={() => setRevealed((r) => !r)}
            >
              {revealed ? t('study.interview.hideAnswer') : t('study.interview.showAnswer')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => go(-1)} disabled={cards.length < 2}>
              {t('study.interview.previous')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => go(1)} disabled={cards.length < 2}>
              {t('study.interview.next')}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t('study.interview.empty')}</p>
      )}
    </div>
  );
}

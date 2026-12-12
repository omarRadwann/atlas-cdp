/**
 * WHAT   An interview-practice block: each question hides its model answer until the reader asks
 *        for it, then the reader grades himself ("I knew it" / "Review again").
 * WHY    Recall beats re-reading. Answering out loud first, then checking, is how you prepare
 *        for a spoken interview.
 * TOPIC  Accessible disclosure pattern (button + aria-expanded + aria-controls); derived state.
 * HOW    State is two small maps keyed by question index: which answers are open, and the
 *        self-grade. The score is DERIVED during render from the grades; it is never stored.
 * TRADE-OFF  Self-grading, not automatic marking: spoken answers cannot be checked by string
 *        matching, and a multiple-choice quiz would test recognition, not recall.
 * SAY IT "Store the minimum state and derive the rest during render."
 * SEE    apps/portal/src/features/learn/types.ts (LessonQuestion)
 */
import { Badge, Button, Card, CardContent, cn } from '@atlas/ui';
import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LessonQuestion } from '../types.ts';

export interface QuizProps {
  questions: readonly LessonQuestion[];
  /** Heading above the list. Default: "Interview questions". */
  title?: string;
  className?: string;
}

type Grade = 'knew' | 'review';

/**
 * Renders the lesson's questions as a self-check quiz.
 * @example
 * <Quiz questions={[{ q: 'What is a fiber?', a: 'A unit of work...', pocket: 'A fiber is...' }]} />
 */
export function Quiz({ questions, title, className }: QuizProps) {
  const { t } = useTranslation('learn');
  const baseId = useId();
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const [grades, setGrades] = useState<Readonly<Record<number, Grade>>>({});

  // Derived, not stored: the score always matches the grades.
  const knew = Object.values(grades).filter((grade) => grade === 'knew').length;
  const graded = Object.keys(grades).length;

  function toggle(index: number) {
    setOpen((previous) => {
      // PITFALL: never mutate the Set in state; React compares by reference and would not re-render.
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  if (questions.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('components.quiz.empty')}</p>;
  }

  return (
    <section className={cn('grid gap-3', className)} aria-labelledby={`${baseId}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${baseId}-title`} className="text-lg font-semibold">
          {title ?? t('components.quiz.title')}
        </h2>
        <Badge tone={graded === questions.length ? 'success' : 'neutral'} aria-live="polite">
          {t('components.quiz.score', { knew, total: questions.length })}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">{t('components.quiz.hint')}</p>
      <ol className="grid gap-3">
        {questions.map((question, index) => {
          const isOpen = open.has(index);
          const answerId = `${baseId}-answer-${index}`;
          const grade = grades[index];
          return (
            <li key={question.q}>
              <Card>
                <CardContent className="grid gap-3 pt-4">
                  <p className="font-medium">
                    <span className="text-muted-foreground">{index + 1}. </span>
                    {question.q}
                  </p>
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-expanded={isOpen}
                      aria-controls={answerId}
                      onClick={() => toggle(index)}
                    >
                      <ChevronDown className={cn('transition-transform', isOpen && 'rotate-180')} aria-hidden />
                      {isOpen ? t('components.quiz.hide') : t('components.quiz.show')}
                    </Button>
                  </div>
                  <div id={answerId} hidden={!isOpen} className="grid gap-2 border-s-2 border-primary ps-3">
                    <p className="text-sm leading-6">{question.a}</p>
                    {question.pocket ? (
                      <p className="text-sm">
                        <strong>{t('components.quiz.pocket')}</strong> {question.pocket}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2" role="group" aria-label={t('components.quiz.gradeLabel')}>
                      <Button
                        size="sm"
                        variant={grade === 'knew' ? 'primary' : 'outline'}
                        aria-pressed={grade === 'knew'}
                        onClick={() => setGrades((g) => ({ ...g, [index]: 'knew' }))}
                      >
                        {t('components.quiz.knew')}
                      </Button>
                      <Button
                        size="sm"
                        variant={grade === 'review' ? 'secondary' : 'outline'}
                        aria-pressed={grade === 'review'}
                        onClick={() => setGrades((g) => ({ ...g, [index]: 'review' }))}
                      >
                        {t('components.quiz.review')}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

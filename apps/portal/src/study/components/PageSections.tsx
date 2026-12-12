/**
 * WHAT   The sections of one Study page (Try it, On the screen, state, flows, patterns, roles,
 *        tests, files), used by the panel's "This page" tab and by the printable /study guide.
 * WHY    One component for both places keeps the panel and the PDF in step.
 * TOPIC  Composition with a `mode` prop; native `<details>` for collapsible sections;
 *        `useSyncExternalStore` progress (via useTryProgress).
 * HOW    - mode 'panel': each section is a `<details>` (keyboard and screen-reader friendly with
 *          no script). "Try it" and "On the screen" start open.
 *        - mode 'print': every section is open, as a heading plus content, and the "Try it"
 *          checkboxes become a plain list.
 *        - State homes get a coloured dot plus the name (colour is never the only signal).
 * TRADE-OFF  `<details>` keeps no open state in React, so it resets when the page changes; that is
 *        what we want for a new page.
 * SAY IT "Native details/summary gives an accessible disclosure without any JavaScript."
 * SEE    apps/portal/src/study/components/StudyPanel.tsx, apps/portal/src/study/StudyGuidePage.tsx
 */
import { Badge, Checkbox, cn } from '@atlas/ui';
import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { sourceUrl } from '@/shared/lib/source-url.ts';
import type { Role, StateHome, StudyPage } from '../content/types.ts';
import { useTryProgress } from '../progress.ts';

export type SectionsMode = 'panel' | 'print';

/** Dot colour per state home. A Record makes the compiler demand a colour for every home. */
const HOME_DOT: Record<StateHome, string> = {
  url: 'bg-sky-500',
  'tanstack-query': 'bg-rose-500',
  redux: 'bg-violet-500',
  zustand: 'bg-amber-500',
  'local-state': 'bg-emerald-500',
  ref: 'bg-slate-500',
  'local-storage': 'bg-orange-500',
  dom: 'bg-teal-500',
  'external-store': 'bg-indigo-500',
  server: 'bg-zinc-700',
  derived: 'bg-lime-500',
  module: 'bg-fuchsia-500',
};

/** A badge for a state home: coloured dot + name. @example <StateHomeBadge home="url" /> */
export function StateHomeBadge({ home }: { home: StateHome }) {
  return (
    <Badge tone="outline" className="whitespace-nowrap font-mono">
      <span aria-hidden className={cn('size-2 rounded-full', HOME_DOT[home])} />
      {home}
    </Badge>
  );
}

/** A link to a repo file on GitHub; the visible text is the path. @example <SourceFileLink path="README.md" /> */
export function SourceFileLink({ path, children }: { path: string; children?: ReactNode }) {
  return (
    <a
      href={sourceUrl(path)}
      target="_blank"
      rel="noreferrer"
      className="study-link inline-flex items-baseline gap-1 break-all rounded-sm font-mono text-xs text-primary underline-offset-2 hover:underline"
    >
      {children ?? path}
      <ExternalLink aria-hidden className="size-3 shrink-0 print:hidden" />
    </a>
  );
}

function Section({
  mode,
  title,
  defaultOpen = false,
  children,
}: {
  mode: SectionsMode;
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  if (mode === 'print') {
    return (
      <section className="study-section grid gap-2">
        <h3 className="text-base font-semibold">{title}</h3>
        {children}
      </section>
    );
  }
  return (
    <details open={defaultOpen} className="border-b py-2">
      <summary className="cursor-pointer rounded-sm py-1 text-sm font-semibold">{title}</summary>
      <div className="grid gap-2 pt-2 text-sm">{children}</div>
    </details>
  );
}

function TryIt({ page, mode }: { page: StudyPage; mode: SectionsMode }) {
  const { t } = useTranslation();
  const { done, toggle } = useTryProgress(page.id);
  const total = page.tryIt.length;
  const count = page.tryIt.filter((step) => done.has(step.id)).length;
  const percent = total === 0 ? 0 : Math.round((count / total) * 100);
  if (mode === 'print') {
    return (
      <ol className="ms-5 grid list-decimal gap-1">
        {page.tryIt.map((step) => (
          <li key={step.id}>
            {step.action} <span className="text-muted-foreground">— {step.notice}</span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div className="grid gap-2">
      <div className="grid gap-1">
        <div
          role="progressbar"
          aria-label={t('study.progressLabel')}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={count}
          aria-valuetext={t('study.progress', { done: count, total })}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">{t('study.progress', { done: count, total })}</p>
      </div>
      <ul className="grid gap-2">
        {page.tryIt.map((step) => {
          const id = `try-${page.id}-${step.id}`;
          return (
            <li key={step.id} className="flex items-start gap-2">
              <Checkbox
                id={id}
                className="mt-0.5"
                checked={done.has(step.id)}
                onCheckedChange={() => toggle(step.id)}
              />
              <label htmlFor={id} className={cn('grid gap-0.5', done.has(step.id) && 'text-muted-foreground')}>
                <span>{step.action}</span>
                <span className="text-xs text-muted-foreground">{step.notice}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface PageSectionsProps {
  page: StudyPage;
  mode: SectionsMode;
  /** The signed-in user's role, highlighted in "Roles". */
  role?: Role | undefined;
  /** Extra sections after "Try it" (the guide adds its request list). */
  afterTryIt?: ReactNode;
}

/**
 * Every section of one page.
 * @example <PageSections page={page} mode="panel" role="marketer" />
 */
export function PageSections({ page, mode, role, afterTryIt }: PageSectionsProps) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-1">
      {page.tryIt.length > 0 ? (
        <Section mode={mode} title={t('study.sections.tryIt')} defaultOpen>
          <TryIt page={page} mode={mode} />
        </Section>
      ) : null}
      {afterTryIt}
      {page.screen.length > 0 ? (
        <Section mode={mode} title={t('study.sections.screen')} defaultOpen>
          <ul className="grid gap-2">
            {page.screen.map((part) => (
              <li key={`${part.name}-${part.component}`} className="grid gap-0.5">
                <span>
                  <strong className="font-medium">{part.name}</strong> →{' '}
                  <code className="font-mono text-xs">{part.component}</code>
                </span>
                <span className="text-xs text-muted-foreground">{part.note}</span>
                <SourceFileLink path={part.file} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {page.state.length > 0 ? (
        <Section mode={mode} title={t('study.sections.state')}>
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="text-muted-foreground">
                <th scope="col" className="py-1 pe-2 text-start font-medium">
                  {t('study.table.what')}
                </th>
                <th scope="col" className="py-1 pe-2 text-start font-medium">
                  {t('study.table.home')}
                </th>
                <th scope="col" className="py-1 text-start font-medium">
                  {t('study.table.why')}
                </th>
              </tr>
            </thead>
            <tbody>
              {page.state.map((item) => (
                <tr key={`${item.what}-${item.home}`} className="border-t align-top">
                  <td className="py-1 pe-2">{item.what}</td>
                  <td className="py-1 pe-2">
                    <StateHomeBadge home={item.home} />
                  </td>
                  <td className="py-1 text-muted-foreground">{item.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      ) : null}
      {page.flows.length > 0 ? (
        <Section mode={mode} title={t('study.sections.flows')}>
          {page.flows.map((flow) =>
            mode === 'print' ? (
              <div key={flow.title} className="grid gap-1">
                <h4 className="font-medium">{flow.title}</h4>
                <ol className="ms-5 grid list-decimal gap-0.5">
                  {flow.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ) : (
              <details key={flow.title} className="rounded-md border px-2 py-1">
                <summary className="cursor-pointer rounded-sm font-medium">{flow.title}</summary>
                <ol className="ms-5 grid list-decimal gap-0.5 py-1">
                  {flow.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </details>
            ),
          )}
        </Section>
      ) : null}
      {page.patterns.length > 0 ? (
        <Section mode={mode} title={t('study.sections.patterns')}>
          <ul className="grid gap-2">
            {page.patterns.map((pattern) => (
              <li key={`${pattern.name}-${pattern.file}`} className="grid gap-0.5">
                <strong className="font-medium">{pattern.name}</strong>
                <span className="text-xs text-muted-foreground">{pattern.why}</span>
                <SourceFileLink path={pattern.file} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {page.roles.length > 0 ? (
        <Section mode={mode} title={t('study.sections.roles')}>
          <ul className="grid gap-1">
            {page.roles.map((item) => (
              <li
                key={item.role}
                className={cn('rounded-md px-2 py-1', item.role === role && mode === 'panel' && 'bg-primary-soft')}
              >
                <strong className="font-medium capitalize">{item.role}</strong>
                {item.role === role && mode === 'panel' ? (
                  <Badge tone="primary" className="ms-2">
                    {t('study.you')}
                  </Badge>
                ) : null}
                <span className="block text-xs text-muted-foreground">{item.sees}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {page.tests.length > 0 ? (
        <Section mode={mode} title={t('study.sections.tests')}>
          <ul className="grid gap-1">
            {page.tests.map((test) => (
              <li key={test.action}>
                {test.action} <span className="text-muted-foreground">→ {test.expect}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {page.files.length > 0 ? (
        <Section mode={mode} title={t('study.sections.files')}>
          <ol className="ms-5 grid list-decimal gap-1">
            {page.files.map((file) => (
              <li key={file.path}>
                <SourceFileLink path={file.path} />
                <span className="block text-xs text-muted-foreground">{file.why}</span>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}
      <p className="pt-2 text-sm">
        <SourceFileLink path={page.walkthrough}>{t('study.longChapter')}</SourceFileLink>
      </p>
    </div>
  );
}

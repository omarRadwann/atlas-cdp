/**
 * WHAT   A "View source" link to a real file of this repository, with a short note.
 * WHY    A lesson is only convincing when it shows the idea used in real code. The link takes
 *        the reader from the lesson to the file in the Atlas app that uses it.
 * TOPIC  Accessible links that open a new tab; configuration in one place.
 * HOW    The path is repo-relative ("packages/domain/src/history/history.ts"). We join it to
 *        SOURCE_BASE_URL (config.ts). The visible text is the path, so it is useful even offline.
 * TRADE-OFF  Links go to the hosted repository, not to an in-app code viewer. An in-app viewer
 *        would need the source files in the bundle.
 * SAY IT "Every lesson links to the production file that uses the idea."
 * SEE    apps/portal/src/features/learn/config.ts, apps/portal/src/features/learn/__tests__/source-links.test.ts
 */
import { cn } from '@atlas/ui';
import { ExternalLink, FileCode2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { sourceUrl } from '../config.ts';

export interface SourceLinkProps {
  /** Repo-relative path, e.g. 'apps/portal/src/features/learn/registry.ts'. */
  path: string;
  /** What to look at in that file. */
  note?: string;
  className?: string;
}

/**
 * A "View source" link.
 * @example
 * <SourceLink path="packages/domain/src/history/history.ts" note="The Command pattern behind undo." />
 */
export function SourceLink({ path, note, className }: SourceLinkProps) {
  const { t } = useTranslation('learn');
  return (
    <span className={cn('inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5', className)}>
      <a
        href={sourceUrl(path)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 rounded-sm font-mono text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        dir="ltr"
      >
        <FileCode2 className="size-4 shrink-0" aria-hidden />
        <span className="break-all">{path}</span>
        <ExternalLink className="size-3 shrink-0" aria-hidden />
        {/* Screen readers hear that the link opens a new tab. */}
        <span className="sr-only">{t('components.sourceLink.newTab')}</span>
      </a>
      {note ? <span className="text-sm text-muted-foreground">{note}</span> : null}
    </span>
  );
}

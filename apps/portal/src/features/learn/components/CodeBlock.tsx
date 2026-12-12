/**
 * WHAT   A read-only code block with syntax colours, line numbers, optional highlighted lines,
 *        an optional title, and a copy button.
 * WHY    Lessons explain code. Colours and line highlights let the text point at "line 4".
 * TOPIC  Accessible components: a focusable scroll region; memoising pure, costly work.
 * HOW    `tokenize` (lib/highlight.ts) turns the string into tokens; `splitLines` groups them by
 *        line; each token becomes a coloured <span>. `useMemo` keeps the tokens while only the
 *        "copied" state changes.
 * TRADE-OFF  Our own tiny lexer instead of Shiki or Prism: no dependency and no extra chunk, but
 *        less exact colours. Code is always shown left-to-right, even in Arabic.
 * SAY IT "Code is data: tokenize once, memoise it, and render spans."
 * SEE    apps/portal/src/features/learn/lib/highlight.ts
 */
import { Button, cn } from '@atlas/ui';
import { Check, Copy } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { splitLines, tokenize, type CodeLanguage, type TokenKind } from '../lib/highlight.ts';

export interface CodeBlockProps {
  /** The code to show. Leading and trailing blank lines are trimmed. */
  code: string;
  /** Default 'tsx'. */
  language?: CodeLanguage;
  /** Small caption above the code, e.g. a file name. */
  title?: string;
  /** 1-based line numbers to highlight. */
  highlight?: readonly number[];
  className?: string;
}

const TOKEN_CLASS: Record<TokenKind, string> = {
  comment: 'text-muted-foreground italic',
  string: 'text-success',
  keyword: 'text-primary font-semibold',
  number: 'text-warning',
  type: 'text-danger',
  function: 'text-foreground font-semibold',
  punctuation: 'text-muted-foreground',
  plain: '',
};

/**
 * Shows highlighted code.
 * @example
 * <CodeBlock title="useCounter.ts" highlight={[2]} code={`const [n, setN] = useState(0);\nsetN((n) => n + 1);`} />
 */
export function CodeBlock({ code, language = 'tsx', title, highlight = [], className }: CodeBlockProps) {
  const { t } = useTranslation('learn');
  const titleId = useId();
  const [copied, setCopied] = useState(false);
  const trimmed = code.replace(/^\s*\n/, '').replace(/\s+$/, '');
  // WHY useMemo: tokenizing is pure and the only other state (copied) should not redo it.
  const lines = useMemo(() => splitLines(tokenize(trimmed, language)), [trimmed, language]);
  const highlighted = new Set(highlight);

  async function copy() {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // PITFALL: the clipboard API needs a secure context and permission; failing is normal. Stay quiet.
      setCopied(false);
    }
  }

  return (
    <figure className={cn('overflow-hidden rounded-lg border bg-surface', className)} dir="ltr">
      <figcaption className="flex items-center justify-between gap-2 border-b bg-muted px-3 py-1 text-xs text-muted-foreground">
        <span id={titleId}>{title ?? language.toUpperCase()}</span>
        <Button variant="ghost" size="sm" onClick={() => void copy()} aria-label={t('components.codeBlock.copy')}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          <span aria-live="polite">{copied ? t('components.codeBlock.copied') : null}</span>
        </Button>
      </figcaption>
      {/* A scrollable region must be focusable so keyboard users can scroll it (WCAG 2.1.1). */}
      <pre className="overflow-x-auto p-3 text-[13px] leading-6" tabIndex={0} role="region" aria-labelledby={titleId}>
        <code className="grid min-w-max font-mono">
          {lines.map((line, index) => (
            <span
              // Lines never reorder, so the index is a stable key here.
              key={index}
              className={cn('flex gap-4 pe-3', highlighted.has(index + 1) && 'bg-primary-soft')}
              data-highlighted={highlighted.has(index + 1) || undefined}
            >
              <span className="w-6 shrink-0 select-none text-end text-muted-foreground" aria-hidden>
                {index + 1}
              </span>
              <span>
                {line.length === 0
                  ? ' '
                  : line.map((token, tokenIndex) => (
                      <span key={tokenIndex} className={TOKEN_CLASS[token.kind]}>
                        {token.text}
                      </span>
                    ))}
              </span>
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}

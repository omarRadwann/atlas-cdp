/**
 * WHAT   A tiny syntax highlighter for TypeScript/TSX snippets: turns code into typed tokens.
 * WHY    Lessons show a lot of code. A full highlighter (Shiki, Prism) is a new dependency and
 *        a big chunk; Stage 2 adds no dependencies. Ninety lines cover what lessons need.
 * TOPIC  Advanced TypeScript: discriminated unions as data (`Token`), sticky regular expressions.
 * HOW    One regular expression per token kind, tried in order at the current position with the
 *        sticky flag `y` (match only HERE, not later in the string). The first match wins.
 *        Anything that matches nothing becomes one plain character, so the loop always moves on.
 * TRADE-OFF  It is a lexer, not a parser: it does not know a type position from a value position.
 *        Capitalised words are coloured as "type" — good enough for teaching snippets.
 * SAY IT "A sticky regex lexer is a cheap, dependency-free highlighter for small snippets."
 * SEE    apps/portal/src/features/learn/components/CodeBlock.tsx
 */

export type TokenKind = 'comment' | 'string' | 'keyword' | 'number' | 'type' | 'function' | 'punctuation' | 'plain';

export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
}

export type CodeLanguage = 'ts' | 'tsx' | 'js' | 'json' | 'bash' | 'text';

const KEYWORDS = new Set(
  (
    'abstract as asserts async await break case catch class const continue default delete do else enum export ' +
    'extends false finally for from function if implements import in infer instanceof interface is keyof let ' +
    'new null never readonly return satisfies static super switch this throw true try type typeof undefined ' +
    'unique unknown any void while yield string number boolean bigint symbol object'
  ).split(' '),
);

// Order matters: comments before punctuation (both start with "/"), strings before words.
const RULES: readonly (readonly [TokenKind | 'word', RegExp])[] = [
  ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*/y],
  ['string', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/y],
  ['number', /\b\d[\d_]*(?:\.\d+)?n?\b/y],
  ['word', /[A-Za-z_$][\w$]*/y],
  ['punctuation', /[{}()[\];,.<>:=?!&|+\-*/%^~@]+/y],
];

/**
 * Splits code into tokens.
 * @example
 * tokenize('const x = 1;', 'ts');
 * // [{ kind: 'keyword', text: 'const' }, { kind: 'plain', text: ' ' }, { kind: 'plain', text: 'x' }, ...]
 */
export function tokenize(code: string, language: CodeLanguage = 'tsx'): Token[] {
  if (language === 'text') return [{ kind: 'plain', text: code }];
  const tokens: Token[] = [];
  let position = 0;
  outer: while (position < code.length) {
    for (const [kind, regex] of RULES) {
      // PITFALL: `#` starts a comment only in bash; in TS it is a private field.
      if (kind === 'comment' && code[position] === '#' && language !== 'bash') continue;
      regex.lastIndex = position;
      const match = regex.exec(code);
      if (!match) continue;
      const text = match[0];
      position += text.length;
      tokens.push({ kind: kind === 'word' ? classifyWord(text, code, position) : kind, text });
      continue outer;
    }
    tokens.push({ kind: 'plain', text: code.charAt(position) });
    position += 1;
  }
  return tokens;
}

/** Decides if a word is a keyword, a type (Capitalised), a function call, or plain. */
function classifyWord(word: string, code: string, end: number): TokenKind {
  if (KEYWORDS.has(word)) return 'keyword';
  if (/^[A-Z]/.test(word)) return 'type';
  if (code.charAt(end) === '(') return 'function';
  return 'plain';
}

/**
 * Splits a token list into lines, so the code block can number and highlight lines.
 * @example splitLines(tokenize('a\nb')).length // 2
 */
export function splitLines(tokens: readonly Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const token of tokens) {
    const parts = token.text.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1]?.push({ kind: token.kind, text: part });
    });
  }
  return lines;
}

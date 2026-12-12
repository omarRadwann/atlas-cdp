/**
 * WHAT   Lesson: template literal types, string-manipulation types, and parsing strings with `infer`.
 * WHY    Typed routes, event names, i18n keys and CSS variables are all strings with structure.
 *        Template literal types let the compiler check that structure.
 * TOPIC  Advanced TypeScript: `${A}-${B}` types, union cross products, `Uppercase`/`Capitalize`,
 *        `infer` inside a template, recursive conditional types.
 * HOW    The demo parses a route pattern such as '/customers/:id/events/:eventId' the way the
 *        recursive type `RouteParams<P>` does, shows each recursion step, then lets the reader
 *        fill the params to build a URL. Type tests check RouteParams with the real compiler.
 * TRADE-OFF  Recursive string types are slow for long inputs and give hard error messages;
 *        use them for short, fixed strings like routes and keys, not for free text.
 * SAY IT "Template literal types describe the shape of strings; with infer they can even parse a string at compile time."
 * SEE    apps/portal/src/features/learn/types.ts (LessonId), learn/typescript/mapped-types
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Input, Label } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock } from '../../components/index.ts';
import { defineLesson, type LessonId } from '../../types.ts';
import { StepList, type Step } from './lib/StepList.tsx';
import type { Equal, Expect } from './lib/type-test.ts';

// --- The real types -------------------------------------------------------------------------
type RouteParams<P extends string> = P extends `${string}:${infer Param}/${infer Rest}`
  ? Param | RouteParams<`/${Rest}`>
  : P extends `${string}:${infer Param}`
    ? Param
    : never;

type ParamsObject<P extends string> = Record<RouteParams<P>, string>; // a mapped type: { [K in RouteParams<P>]: string }

type Size = 'sm' | 'md';
type Tone = 'primary' | 'danger';

/** Builds a URL from a pattern; the compiler demands exactly the right params. */
function buildPath<P extends string>(pattern: P, params: ParamsObject<P>): string {
  return pattern.replace(/:([^/]+)/g, (_match, name: string) =>
    encodeURIComponent((params as Record<string, string>)[name] ?? ''),
  );
}

export const built = buildPath('/customers/:id/events/:eventId', { id: 'cus_1', eventId: 'evt_9' });

export type TypeChecks = [
  Expect<Equal<RouteParams<'/customers/:id/events/:eventId'>, 'id' | 'eventId'>>,
  Expect<Equal<RouteParams<'/learn'>, never>>,
  Expect<Equal<ParamsObject<'/segments/:segmentId'>, { segmentId: string }>>,
  // A union inside a template makes every combination (a cross product):
  Expect<Equal<`btn-${Size}-${Tone}`, 'btn-sm-primary' | 'btn-sm-danger' | 'btn-md-primary' | 'btn-md-danger'>>,
  Expect<Equal<Uppercase<'get'>, 'GET'>>,
  Expect<Equal<`on${Capitalize<'click' | 'focus'>}`, 'onClick' | 'onFocus'>>,
  // Atlas lesson ids are checked the same way:
  Expect<Equal<'typescript/satisfies' extends LessonId<'typescript'> ? true : false, true>>,
  Expect<Equal<'state/satisfies' extends LessonId<'typescript'> ? true : false, false>>,
  Expect<Equal<typeof built, string>>,
];
// @ts-expect-error -- the pattern has :id, so { segmentId } is the wrong params object.
buildPath('/customers/:id', { segmentId: 'x' });

/** Runtime mirror of RouteParams, recording each recursive step. */
function parseParams(pattern: string): { params: string[]; steps: Step[] } {
  const steps: Step[] = [];
  const params: string[] = [];
  let rest = pattern;
  for (let depth = 0; depth < 20; depth += 1) {
    const colon = rest.indexOf(':');
    if (colon === -1) {
      steps.push({
        code: `RouteParams<'${rest}'>  =>  never`,
        note: 'No ":" left, neither pattern matches, so this level adds never (nothing).',
      });
      break;
    }
    const after = rest.slice(colon + 1);
    const slash = after.indexOf('/');
    if (slash === -1) {
      params.push(after);
      steps.push({
        code: `'${rest}' extends \`\${string}:\${infer Param}\`  =>  Param = '${after}'`,
        note: 'The first pattern needs a "/" after the param and fails; the second pattern matches the last param. Recursion stops.',
      });
      break;
    }
    const param = after.slice(0, slash);
    const next = `/${after.slice(slash + 1)}`;
    params.push(param);
    steps.push({
      code: `'${rest}' extends \`\${string}:\${infer Param}/\${infer Rest}\`  =>  Param = '${param}', Rest = '${after.slice(slash + 1)}'`,
      note: `\${string} takes the text before the first ":". Param takes the text up to the next "/". Result so far: '${param}' | RouteParams<'${next}'>.`,
    });
    rest = next;
  }
  steps.push({
    code: params.length ? params.map((p) => `'${p}'`).join(' | ') : 'never',
    note: 'Join the results into one union.',
  });
  return { params, steps };
}

function Demo() {
  const [pattern, setPattern] = useState('/customers/:id/events/:eventId');
  const [values, setValues] = useState<Record<string, string>>({ id: 'cus_1', eventId: 'evt_9' });
  const patternId = useId();
  const { params, steps } = parseParams(pattern);
  const missing = params.filter((name) => !values[name]);
  const url = pattern.replace(/:([^/]+)/g, (_m, name: string) => encodeURIComponent(values[name] ?? `:${name}`));

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Edit the route pattern. Watch how <code>RouteParams</code> peels off one param per recursion. Then fill the
        params: the build function needs exactly these keys.
      </p>
      <div className="grid gap-1">
        <Label htmlFor={patternId}>Route pattern P</Label>
        <Input
          id={patternId}
          value={pattern}
          onChange={(event) => setPattern(event.target.value)}
          dir="ltr"
          className="font-mono"
        />
      </div>
      <StepList key={pattern} steps={steps} />
      <div className="grid gap-3 sm:grid-cols-2">
        {params.map((name) => (
          <ParamField
            key={name}
            name={name}
            value={values[name] ?? ''}
            onChange={(value) => setValues((v) => ({ ...v, [name]: value }))}
          />
        ))}
      </div>
      <p className="grid gap-1 text-sm" aria-live="polite">
        <span>
          ParamsObject&lt;P&gt; = <code>{`{ ${params.map((p) => `${p}: string`).join('; ')} }`}</code>
        </span>
        <span>
          buildPath(P, params) ={' '}
          {missing.length ? (
            <Badge tone="danger">compile error: missing {missing.join(', ')}</Badge>
          ) : (
            <Badge tone="success">
              <span dir="ltr">{url}</span>
            </Badge>
          )}
        </span>
      </p>
    </div>
  );
}

function ParamField({ name, value, onChange }: { name: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{name}</Label>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} dir="ltr" />
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A <strong>template literal type</strong> looks like a JavaScript template string, but it builds a string{' '}
        <em>type</em>:{' '}
        <code>
          `/learn/${'{'}Track{'}'}`
        </code>
        . Put a union inside and TypeScript makes every combination (a cross product).
      </p>
      <CodeBlock
        title="Building string types"
        code={`type Size = 'sm' | 'md';
type Tone = 'primary' | 'danger';
type ButtonClass = \`btn-\${Size}-\${Tone}\`;
// 'btn-sm-primary' | 'btn-sm-danger' | 'btn-md-primary' | 'btn-md-danger'

type Handler = \`on\${Capitalize<'click' | 'focus'>}\`; // 'onClick' | 'onFocus'
type Method = Uppercase<'get' | 'post'>;               // 'GET' | 'POST'
type CssVar = \`--\${string}\`;                          // any string that starts with --`}
      />
      <h3>Parsing strings with infer</h3>
      <p>
        Inside a conditional type, a template pattern can capture pieces with <code>infer</code>. TypeScript matches
        from the left:{' '}
        <code>
          ${'{'}string{'}'}
        </code>{' '}
        or an <code>infer</code> before a fixed text takes the <strong>shortest</strong> text up to the first place
        where the fixed text appears. Recursion handles a list of pieces.
      </p>
      <CodeBlock
        title="RouteParams: a recursive parser"
        highlight={[1, 2]}
        code={`type RouteParams<P extends string> =
  P extends \`\${string}:\${infer Param}/\${infer Rest}\`
    ? Param | RouteParams<\`/\${Rest}\`>     // one param, then recurse on the rest
    : P extends \`\${string}:\${infer Param}\`
      ? Param                               // the last param
      : never;                              // no params

RouteParams<'/customers/:id/events/:eventId'> // 'id' | 'eventId'`}
      />
      <p>
        Combine it with a mapped type and a function can demand exactly the right params:{' '}
        <code>buildPath(&apos;/customers/:id&apos;, {'{ id }'})</code> compiles, and a missing or extra key does not.
        React Router uses the same technique: its <code>PathParam</code> type parses a path pattern, so{' '}
        <code>generatePath(&apos;/customers/:id&apos;, &#123; id &#125;)</code> knows that <code>id</code> is
        required.
      </p>
      <Callout tone="info">
        Atlas uses one in <code>features/learn/types.ts</code>:{' '}
        <code>
          LessonId&lt;T&gt; = `${'{'}T{'}'}/${'{'}string{'}'}`
        </code>
        . A lesson filed under the <code>typescript</code> track must have an id that starts with{' '}
        <code>typescript/</code>, or it does not compile.
      </Callout>
      <Callout tone="pitfall">
        Template types over big unions grow fast: three unions of 10 members make 1,000 members. The compiler has a
        limit (100,000), and long recursive types slow down the editor. Keep them for small, fixed sets.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/template-literal-types',
  track: 'typescript',
  order: 4,
  title: 'Template literal types',
  summary:
    'Describe the shape of strings: cross products of unions, Capitalize and friends, and parsing route params with infer.',
  sayIt:
    'Template literal types describe string shapes; unions inside them make every combination, and with infer and recursion they can parse a route string into its param names.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/types.ts',
      note: 'LessonId<T> = `${T}/${string}` ties a lesson id to its track at compile time.',
    },
    {
      path: 'apps/portal/src/features/learn/lib/lesson-utils.ts',
      note: 'lessonPath returns the type `/learn/${LessonId}`.',
    },
    {
      path: 'packages/domain/src/auth/permissions.ts',
      note: "Permissions are 'area:action' strings such as 'segments:write'.",
    },
  ],
  questions: [
    {
      q: 'What are template literal types and where are they useful?',
      a: 'They build string literal types with the same syntax as template strings, for example `on${Capitalize<Event>}`. A union inside produces every combination. They are useful for strings with structure: event handler names, CSS variable names, route paths, i18n keys, and ids with a prefix. Combined with mapped types and key remapping they generate APIs, such as `getName` from `name`. The built-in helpers `Uppercase`, `Lowercase`, `Capitalize` and `Uncapitalize` change case.',
      pocket: 'They type structured strings and can generate key names from other keys.',
    },
    {
      q: 'How would you extract the params from a route string type like "/users/:id/posts/:postId"?',
      a: 'With a recursive conditional type that uses `infer` inside a template pattern. The first branch matches `${string}:${infer Param}/${infer Rest}`, returns `Param` and recurses on the rest. The second branch matches the last param `${string}:${infer Param}`. If neither matches, the result is never. The result is a union of names, and a mapped type `{ [K in RouteParams<P>]: string }` turns it into a params object that a `buildPath` function can require.',
      pocket: 'Recursive conditional type with infer in a template pattern, then a mapped type over the result.',
    },
    {
      q: 'What are the limits of template literal types?',
      a: 'Cross products grow very fast, and TypeScript stops at 100,000 union members. Recursive string types have a depth limit and can make the editor slow. Error messages for a wrong string are often long and hard to read. They only help with strings known at compile time: a value typed as plain `string`, such as user input, cannot be proven to match a pattern, so the compiler rejects it until you check it at runtime. So I use them for small fixed sets and validate runtime strings with a function or a schema.',
      pocket: 'Big unions explode, recursion is slow, and plain string values are not checked.',
    },
  ],
});

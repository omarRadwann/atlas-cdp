/**
 * WHAT   Lesson: right-to-left layout with logical CSS properties, mirrored icons, and Intl formatting.
 * WHY    Atlas ships in Arabic. Every page must flip correctly, and numbers and dates must follow
 *        the user's locale. This is a common senior question in Gulf markets.
 * TOPIC  Design system: RTL; logical properties (`ms-`, `pe-`, `start-`, `text-start`); `rtl:` variant; Intl.
 * HOW    The demo has a LOCAL direction switch (the `dir` attribute on one box, not on <html>).
 *        Two cards sit side by side: one styled with physical classes (left/right), one with
 *        logical classes (start/end). Flip the direction and see which one follows. Below, a
 *        number and a date are formatted with Intl for 'en' and 'ar-EG'.
 * TRADE-OFF  Logical classes are harder to read at first ("start" instead of "left"); the gain is
 *        one stylesheet for both directions, with no `[dir=rtl]` overrides.
 * SAY IT "Write start and end, not left and right; let dir decide, and format numbers with Intl."
 * SEE    apps/portal/src/app/theme/ThemeSync.tsx, packages/ui/src/components/dialog.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Button, Input, Label } from '@atlas/ui';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { Callout, CodeBlock, Compare } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

type Dir = 'ltr' | 'rtl';

function PhysicalCard() {
  return (
    <div className="relative rounded-md border border-l-4 border-l-primary bg-surface py-3 pr-2 pl-4 text-left">
      <span className="absolute top-1 right-2 rounded-sm bg-muted px-1 text-xs">badge</span>
      <p className="font-medium">Physical: ml / pl / left</p>
      <p className="ml-6 text-sm text-muted-foreground">Indented with ml-6</p>
      <p className="mt-2 flex items-center gap-1 text-sm">
        Next <ArrowRight className="size-4" aria-hidden />
      </p>
    </div>
  );
}

function LogicalCard() {
  return (
    <div className="relative rounded-md border border-s-4 border-s-primary bg-surface py-3 ps-4 pe-2 text-start">
      <span className="absolute end-2 top-1 rounded-sm bg-muted px-1 text-xs">badge</span>
      <p className="font-medium">Logical: ms / ps / start</p>
      <p className="ms-6 text-sm text-muted-foreground">Indented with ms-6</p>
      <p className="mt-2 flex items-center gap-1 text-sm">
        Next <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
      </p>
    </div>
  );
}

const LOCALES = ['en', 'ar-EG'] as const;

function Demo() {
  const [dir, setDir] = useState<Dir>('rtl');
  const [amount, setAmount] = useState(1234567.89);
  const [date, setDate] = useState('2026-03-15');
  const amountId = useId();
  const dateId = useId();
  const parsedDate = new Date(`${date}T12:00:00Z`);
  const validDate = !Number.isNaN(parsedDate.getTime());

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Direction of the preview box">
        {(['ltr', 'rtl'] as const).map((value) => (
          <Button
            key={value}
            size="sm"
            variant={dir === value ? 'primary' : 'outline'}
            aria-pressed={dir === value}
            onClick={() => setDir(value)}
          >
            dir=&quot;{value}&quot;
          </Button>
        ))}
      </div>

      {/* Only this box changes direction; the lesson page around it stays as it is. */}
      <div dir={dir} className="grid gap-3 rounded-lg border p-3" data-testid="rtl-preview">
        <div className="grid gap-3 sm:grid-cols-2">
          <PhysicalCard />
          <LogicalCard />
        </div>
        <nav aria-label="Breadcrumb example" className="flex items-center gap-1 text-sm">
          <span>Segments</span>
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
          <span>{dir === 'rtl' ? 'عملاء جدد' : 'New customers'}</span>
        </nav>
      </div>
      <Callout tone="tip">
        Switch to <code>rtl</code>: the logical card moves its border, padding, indent and badge to the other side and
        its arrow turns around. The physical card stays &ldquo;left-handed&rdquo;, which looks broken in Arabic.
      </Callout>

      <div className="grid gap-3 border-t pt-4">
        <div className="flex flex-wrap gap-4">
          <div className="grid gap-1">
            <Label htmlFor={amountId}>Amount</Label>
            <Input
              id={amountId}
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-44"
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={dateId}>Date</Label>
            <Input id={dateId} type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
          </div>
        </div>
        <table className="w-full text-sm">
          <caption className="text-start font-medium">Intl output per locale</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="py-1 text-start">
                Locale
              </th>
              <th scope="col" className="text-start">
                Number
              </th>
              <th scope="col" className="text-start">
                Currency (AED)
              </th>
              <th scope="col" className="text-start">
                Date
              </th>
            </tr>
          </thead>
          <tbody>
            {LOCALES.map((locale) => (
              <tr key={locale} className="border-b">
                <th scope="row" className="py-1 text-start font-mono font-normal">
                  {locale}
                </th>
                <td dir="auto">{new Intl.NumberFormat(locale).format(amount)}</td>
                <td dir="auto">
                  {new Intl.NumberFormat(locale, { style: 'currency', currency: 'AED' }).format(amount)}
                </td>
                <td dir="auto">
                  {validDate
                    ? new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(parsedDate)
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        In Arabic the whole layout mirrors: the sidebar moves to the right, text starts on the right, and arrows that
        mean &ldquo;next&rdquo; point left. The browser does most of this for you when{' '}
        <code>&lt;html dir=&quot;rtl&quot;&gt;</code> is set, but only if your CSS does not hard-code a side.
      </p>
      <h3>Logical properties</h3>
      <p>
        CSS has <strong>logical</strong> properties that follow the writing direction: <code>margin-inline-start</code>{' '}
        instead of <code>margin-left</code>, <code>inset-inline-end</code> instead of <code>right</code>,{' '}
        <code>text-align: start</code>. Tailwind maps them to short classes.
      </p>
      <Compare
        before={
          <CodeBlock
            title="Physical (breaks in RTL)"
            language="text"
            code={`ml-4  pr-2  left-0  text-left  border-l-4  rounded-l-md`}
          />
        }
        after={
          <CodeBlock
            title="Logical (works both ways)"
            language="text"
            code={`ms-4  pe-2  start-0  text-start  border-s-4  rounded-s-md`}
          />
        }
        note="One set of classes, two directions. No [dir=rtl] overrides to keep in sync."
      />
      <h3>Icons and transforms</h3>
      <p>
        Direction icons (arrows, chevrons, &ldquo;back&rdquo;) must mirror; others (a clock, a search glass, a check)
        must not. Use the <code>rtl:</code> variant on the ones that mean direction: <code>rtl:rotate-180</code>.
        Transforms like <code>translate-x</code> are physical too, which is why our Dialog adds{' '}
        <code>rtl:translate-x-1/2</code>.
      </p>
      <h3>Numbers and dates</h3>
      <p>
        Never build &ldquo;1,234.56&rdquo; or &ldquo;15/03/2026&rdquo; by hand. <code>Intl.NumberFormat</code> and{' '}
        <code>Intl.DateTimeFormat</code> know separators, digits (Arabic-Indic digits in <code>ar-EG</code>), currency
        position and month names. Pass the current UI language, and store times in UTC. Creating a formatter is slow, so
        Atlas reuses cached ones from <code>shared/lib/intl.ts</code> (the demo above makes new ones only to keep the
        example short).
      </p>
      <CodeBlock
        code={`import { dateTimeFormat, numberFormat } from '@/shared/lib/intl.ts';
const { i18n } = useTranslation();
numberFormat(i18n.language, { style: 'currency', currency: 'AED' }).format(total);
dateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(event.at));`}
      />
      <Callout tone="pitfall">
        Mixed text like an English product code inside an Arabic sentence can render in a confusing order. Use{' '}
        <code>dir=&quot;auto&quot;</code> or a <code>&lt;bdi&gt;</code> element around user-provided text.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'design-system/rtl',
  track: 'design-system',
  order: 4,
  title: 'Right-to-left (RTL)',
  summary:
    'Logical CSS properties, mirrored direction icons and Intl formatting make one layout work in English and Arabic.',
  sayIt:
    'We set dir on the html element and write only logical classes like ms, pe and start, mirror only directional icons, and format every number and date with Intl.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/app/theme/ThemeSync.tsx',
      note: 'Sets `lang` and `dir` on <html> when the language changes.',
    },
    {
      path: 'packages/ui/src/components/dialog.tsx',
      note: '`start-1/2` plus `rtl:translate-x-1/2` centres the dialog in both directions.',
    },
    {
      path: 'packages/ui/src/components/switch.tsx',
      note: 'The thumb uses `rtl:data-[state=checked]:-translate-x-4`.',
    },
    {
      path: 'apps/portal/src/shared/lib/intl.ts',
      note: 'Cached Intl.NumberFormat and Intl.DateTimeFormat objects, one per locale and options.',
    },
  ],
  questions: [
    {
      q: 'How do you support right-to-left languages in a React app?',
      a: 'Set the dir and lang attributes on the html element from the current language. Write CSS with logical properties (margin-inline-start, inset-inline-end, text-align start) so the layout mirrors on its own. Mirror only icons that show direction, with an rtl variant. Format numbers, currency and dates with Intl using the active locale. Finally test every page in Arabic, because hard-coded left and right values hide in many places.',
      pocket: 'dir on html, logical CSS, mirror direction icons, Intl for numbers and dates.',
    },
    {
      q: 'What are logical CSS properties?',
      a: 'They describe position relative to the writing direction instead of the screen. inline-start is left in English and right in Arabic; block-start is the top in both. Examples are margin-inline-start, padding-inline-end, inset-inline-start and border-start-start-radius. In Tailwind they are classes like ms-4, pe-2, start-0 and rounded-s-md. Using them removes the need for separate RTL overrides.',
      pocket: 'Start and end instead of left and right, resolved by dir.',
    },
    {
      q: 'Which icons should be mirrored in RTL?',
      a: 'Icons that show direction or progress in reading order: arrows, chevrons for next and back, undo and redo, a reply arrow. Icons that represent real objects or time should not flip: a clock, a search glass, a checkmark, a media play button in many designs. Mirroring a clock would look wrong. In code we add rtl:rotate-180 only to the directional ones.',
      pocket: 'Mirror arrows and chevrons, not objects like clocks or checkmarks.',
    },
  ],
});

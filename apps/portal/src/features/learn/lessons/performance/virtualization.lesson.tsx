/**
 * WHAT   Lesson: list virtualization. Render only the rows you can see, not all 10,000.
 * WHY    Every DOM node costs memory, style work and layout. A table with 100,000 rows
 *        cannot be a plain `map`. The Atlas customer list can scroll through 100,000 customers.
 * TOPIC  Virtualization with `@tanstack/react-virtual` (`useVirtualizer`); windowing.
 * HOW    A scroll box has a fixed height. The virtualizer knows the row height and the scroll
 *        offset, so it computes which indexes are visible. We render those rows (plus a few
 *        extra, "overscan") and place each one with an absolute offset. A tall spacer keeps
 *        the scroll bar the right size.
 * TRADE-OFF  Browser find (Ctrl+F) and "select all" cannot see rows that are not in the DOM,
 *        and variable row heights need measuring. The alternative is pagination.
 * SAY IT "Virtualization renders thirty rows of ten thousand, so cost follows the screen, not the data."
 * SEE    packages/ui/src/data-table/data-table.tsx, learn/performance/profiling
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Label, Switch } from '@atlas/ui';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat } from '../../components/index.ts';

const ROW_COUNT = 10_000;
const ROW_HEIGHT = 32;
const VIEWPORT_HEIGHT = 288;
const FIRST_NAMES = ['Amira', 'Bruno', 'Chen', 'Dalia', 'Emil', 'Farah', 'Goran', 'Hana'] as const;

/** Invented row text, computed from the index only. No real people. */
function rowLabel(index: number): string {
  const name = FIRST_NAMES[index % FIRST_NAMES.length] ?? 'Guest';
  return `#${index + 1} ${name} (made-up customer)`;
}

/** Plain rendering: every row becomes a DOM element. */
function PlainRows() {
  const rows = Array.from({ length: ROW_COUNT }, (_, i) => i);
  return (
    <>
      {rows.map((i) => (
        <div key={i} data-row className="flex items-center border-b px-2 text-sm" style={{ height: ROW_HEIGHT }}>
          {rowLabel(i)}
        </div>
      ))}
    </>
  );
}

/** Virtual rendering: only the visible window becomes DOM elements. */
function VirtualRows({ scrollRef }: { scrollRef: React.RefObject<HTMLDivElement | null> }) {
  const virtualizer = useVirtualizer({
    count: ROW_COUNT,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 6,
    // WHY initialRect: in tests (jsdom) the scroll box has height 0, so nothing would render.
    // The real size replaces this value as soon as the browser measures the element.
    initialRect: { width: 400, height: VIEWPORT_HEIGHT },
  });
  return (
    // The tall wrapper makes the scroll bar match the full list.
    <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={item.key}
          data-row
          className="absolute start-0 top-0 flex w-full items-center border-b px-2 text-sm"
          style={{ height: item.size, transform: `translateY(${item.start}px)` }}
        >
          {rowLabel(item.index)}
        </div>
      ))}
    </div>
  );
}

function Demo() {
  const [virtualized, setVirtualized] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const countOutput = useRef<HTMLOutputElement>(null);

  // Count the real row elements after every commit. We write to the DOM through a ref, so
  // counting does not cause another render. PITFALL: setState here would loop.
  useEffect(() => {
    const count = scrollRef.current?.querySelectorAll('[data-row]').length ?? 0;
    if (countOutput.current) countOutput.current.textContent = count.toLocaleString('en-US');
  });

  return (
    <DemoFrame
      title="10,000 rows: plain or virtualized"
      instructions="Scroll the box and watch the DOM row count. Plain mode creates 10,000 elements, so switching to it can pause the page for a moment."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Switch id="virt-switch" checked={virtualized} onCheckedChange={setVirtualized} />
        <Label htmlFor="virt-switch">Virtualized</Label>
        <Badge tone={virtualized ? 'success' : 'warning'}>
          {virtualized ? 'only visible rows' : 'all rows in the DOM'}
        </Badge>
      </div>
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat
          label="Row elements in the DOM"
          value={<output ref={countOutput}>0</output>}
          tone={virtualized ? 'good' : 'bad'}
        />
        <Stat label="Rows in the data" value={ROW_COUNT.toLocaleString('en-US')} />
      </div>
      {/* The scroll box needs a fixed height, or the virtualizer cannot know what is visible. */}
      <div
        ref={scrollRef}
        // WHY tabIndex: keyboard users must be able to scroll this box with the arrow keys.
        tabIndex={0}
        role="region"
        aria-label="Scrollable list of made-up customers"
        className="overflow-auto rounded-md border bg-background"
        style={{ height: VIEWPORT_HEIGHT }}
      >
        {virtualized ? <VirtualRows scrollRef={scrollRef} /> : <PlainRows />}
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A browser can hold a few thousand DOM nodes comfortably. At tens of thousands, memory grows, style calculation
        and layout slow down, and React has to create and compare all of them. But the user sees about ten rows at a
        time. <strong>Virtualization</strong> (also called windowing) renders only those rows.
      </p>
      <h3>How it works</h3>
      <ol>
        <li>The scroll box has a fixed height, and every row has a known (or estimated) height.</li>
        <li>
          From the scroll offset, the library computes the first and last visible index:{' '}
          <code>start = floor(offset / rowHeight)</code>.
        </li>
        <li>
          You render only those rows, each placed with <code>translateY(item.start)</code>, plus a few extra rows above
          and below (<strong>overscan</strong>) so fast scrolling does not show blank space.
        </li>
        <li>
          One tall wrapper has height <code>getTotalSize()</code>, so the scroll bar looks like the full list.
        </li>
      </ol>
      <CodeBlock
        title="useVirtualizer in this demo"
        code={`const virtualizer = useVirtualizer({
  count: 10_000,
  getScrollElement: () => scrollRef.current, // the box that scrolls
  estimateSize: () => 32,                    // row height in px
  overscan: 6,
});
virtualizer.getVirtualItems().map((item) => (
  <div key={item.key} style={{ transform: \`translateY(\${item.start}px)\` }}>
    {rowLabel(item.index)}
  </div>
));`}
      />
      <Compare
        beforeNote="Every row is a real element. The cost grows with the data size."
        before={`<div className="overflow-auto h-72">
  {rows.map((row) => <Row key={row.id} row={row} />)}
</div> // 10,000 rows = 10,000 elements`}
        afterNote="The cost grows with the screen size, not the data size."
        after={`<div ref={scrollRef} className="overflow-auto h-72">
  <div style={{ height: virtualizer.getTotalSize() }}>
    {virtualizer.getVirtualItems().map(renderRow)}
  </div>
</div> // about 20 elements`}
      />
      <h3>Where Atlas uses it</h3>
      <p>
        <code>DataTableGrid</code> in the design system takes a <code>virtual</code> option. With it on, the table
        renders the visible rows plus two spacer rows, so the table keeps its native layout, and it sets{' '}
        <code>aria-rowcount</code> and <code>aria-rowindex</code> so screen readers know the real size. The customers
        list in infinite mode combines this with <code>useInfiniteQuery</code>: it fetches the next cursor page when the
        user scrolls near the end, and a &quot;Load more&quot; button does the same for keyboard users.
      </p>
      <h3>Things to remember</h3>
      <ul>
        <li>
          The scroll element needs a fixed height. In tests (jsdom) it has no layout, so give the virtualizer an{' '}
          <code>initialRect</code>.
        </li>
        <li>Rows with different heights need measuring (the library has a `measureElement` helper).</li>
        <li>Ctrl+F in the browser cannot find text in rows that are not rendered. Offer a search box.</li>
      </ul>
    </Prose>
  );
}

export default defineLesson({
  id: 'performance/virtualization',
  track: 'performance',
  title: 'Virtualization: render only what is visible',
  summary: 'Compare 10,000 plain rows with a virtualized list and watch the number of DOM elements while you scroll.',
  sayIt: 'Virtualization renders thirty rows out of ten thousand, so the cost follows the screen, not the data.',
  order: 20,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/ui/src/data-table/data-table.tsx',
      note: 'DataTableGrid with the `virtual` option: spacer rows and useVirtualizer.',
    },
    {
      path: 'apps/portal/src/features/customers/components/InfiniteCustomerList.tsx',
      note: 'Infinite cursor loading on top of virtual rows, with a Load more button.',
    },
  ],
  questions: [
    {
      q: 'Why virtualize a long list?',
      a: 'Every row is a DOM node, and nodes cost memory, style calculation and layout. A list of tens of thousands rows makes scrolling and updates slow, even if React is fast. Virtualization renders only the rows in the viewport plus a small overscan. The cost then depends on the screen size, not on the data size.',
      pocket: 'Render the visible window only; cost follows the screen, not the data.',
    },
    {
      q: 'How does a virtualizer know which rows to render?',
      a: 'It knows the scroll offset, the height of the viewport and the height of each row. From these it computes the first and last visible index. It adds a few extra rows (overscan) so fast scrolling has no blank gaps. Each row is positioned with an offset, and one tall wrapper keeps the scroll bar correct.',
      pocket: 'Offset plus row height gives the index range; absolute positions and a tall spacer do the rest.',
    },
    {
      q: 'What are the downsides of virtualization?',
      a: 'Browser find and select-all do not see rows that are not in the DOM. Rows with variable height must be measured, which is more work. Accessibility needs care: Atlas sets aria-rowcount and aria-rowindex so screen readers know the full size. For small lists it is not worth the complexity, and sometimes pagination is simpler.',
      pocket: 'No Ctrl+F on hidden rows, harder variable heights, extra ARIA work.',
    },
    {
      q: 'How do you test a virtualized list in jsdom?',
      a: 'jsdom has no layout, so the scroll element has a height of zero and a virtualizer would render nothing. I pass an initialRect so it has a size to start from, or I mock the element size. Then I assert on the rendered rows. For real scrolling behaviour I use a Playwright test in a real browser.',
      pocket: 'Give it an initialRect in jsdom; test real scrolling in Playwright.',
    },
  ],
});

/**
 * WHAT   Lesson: DOM, SVG or canvas? Draw the same points three ways and measure the cost.
 * WHY    The right renderer depends on how many things you draw and how much each needs to be
 *        interactive. Atlas uses all three: DOM for tables, React Flow (DOM nodes, SVG edges) for small graphs,
 *        canvas for big ones.
 * TOPIC  Rendering cost: DOM nodes vs SVG elements vs a canvas bitmap.
 * HOW    A slider chooses N points and a switch chooses the renderer. We record
 *        `performance.now()` in the change handler, then read it again in a layout effect.
 *        That gap is React's render plus the browser's DOM creation for this commit.
 * TRADE-OFF  DOM and SVG give you events, CSS and accessibility for each item, but cost one node
 *        each. Canvas is one node and fast to redraw, but it is only pixels: you do your own
 *        hit testing and accessibility.
 * SAY IT "DOM and SVG cost one node per item, while canvas is one node and costs only my drawing loop, so I pick by how many things I draw."
 * SEE    learn/performance/virtualization, learn/react-flow/performance
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button, Label } from '@atlas/ui';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

type Renderer = 'dom' | 'svg' | 'canvas';

interface Point {
  readonly x: number; // 0 to 100 (percent of the plot)
  readonly y: number;
}

const RENDERERS: readonly { readonly id: Renderer; readonly label: string }[] = [
  { id: 'dom', label: 'DOM divs' },
  { id: 'svg', label: 'SVG circles' },
  { id: 'canvas', label: 'Canvas' },
];

const PLOT_WIDTH = 480;
const PLOT_HEIGHT = 240;

/** A small deterministic hash so the same index always gives the same point (no Math.random). */
function hash01(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function makePoints(count: number): readonly Point[] {
  return Array.from({ length: count }, (_, i) => ({ x: hash01(i + 1) * 100, y: hash01(i + 7919) * 100 }));
}

function DomPoints({ points }: { points: readonly Point[] }) {
  return (
    <>
      {points.map((p, i) => (
        <div
          key={i}
          className="absolute size-1.5 rounded-full bg-primary"
          style={{ insetInlineStart: `${p.x}%`, top: `${p.y}%` }}
        />
      ))}
    </>
  );
}

function SvgPoints({ points }: { points: readonly Point[] }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full" aria-hidden>
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={0.6} className="fill-primary" />
      ))}
    </svg>
  );
}

function CanvasPoints({ points }: { points: readonly Point[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [supported, setSupported] = useState(true);

  // A layout effect, so the drawing finishes inside the same commit that we measure.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    // PITFALL: getContext('2d') returns null in jsdom and in some locked-down browsers.
    const context = canvas?.getContext('2d') ?? null;
    if (!canvas || !context) {
      // Allowed: this runs once per change of `points`, and only flips a flag in the rare "no canvas" case.
      setSupported(false);
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#4f46e5';
    for (const p of points) {
      context.fillRect((p.x / 100) * canvas.width, (p.y / 100) * canvas.height, 3, 3);
    }
  }, [points]);

  return supported ? (
    <canvas ref={canvasRef} width={PLOT_WIDTH} height={PLOT_HEIGHT} className="size-full" aria-hidden />
  ) : (
    <p className="p-3 text-sm text-muted-foreground">
      This environment has no 2D canvas context, so nothing can be drawn here.
    </p>
  );
}

function Demo() {
  const [count, setCount] = useState(500);
  const [renderer, setRenderer] = useState<Renderer>('dom');
  // Bumping `run` remounts the plot, so "Redraw" repeats the full cost with the same settings.
  const [run, setRun] = useState(0);
  const points = useMemo(() => makePoints(count), [count]);

  const startedAt = useRef<number | null>(null);
  const commitOutput = useRef<HTMLOutputElement>(null);
  const frameOutput = useRef<HTMLOutputElement>(null);

  // Handlers: record the start time, then change state. The next commit will read it.
  const begin = () => {
    startedAt.current = performance.now();
  };

  // Runs after React has put the new elements in the DOM (and after child layout effects, such as the canvas draw).
  useLayoutEffect(() => {
    const started = startedAt.current;
    if (started === null) return;
    startedAt.current = null;
    const commitMs = performance.now() - started;
    if (commitOutput.current) commitOutput.current.textContent = `${commitMs.toFixed(1)} ms`;
    // One frame later the browser has done style, layout and paint work for this change.
    const timers: ReturnType<typeof setTimeout>[] = [];
    const frame = requestAnimationFrame(() => {
      const timer = setTimeout(() => {
        if (frameOutput.current) frameOutput.current.textContent = `${(performance.now() - started).toFixed(1)} ms`;
      }, 0);
      timers.push(timer);
    });
    return () => {
      cancelAnimationFrame(frame);
      for (const timer of timers) clearTimeout(timer);
    };
  }, [count, renderer, run]);

  return (
    <DemoFrame
      title="Draw N points three ways"
      instructions="Raise N to 20,000 with DOM or SVG, then switch to Canvas. Read the two measured times after each change."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Label htmlFor="renderer-count">Points: {count.toLocaleString('en-US')}</Label>
        <input
          id="renderer-count"
          type="range"
          min={100}
          max={20000}
          step={100}
          value={count}
          onChange={(e) => {
            begin();
            setCount(Number(e.target.value));
          }}
        />
      </div>
      <Toolbar label="Renderer">
        {RENDERERS.map((r) => (
          <Button
            key={r.id}
            size="sm"
            variant={renderer === r.id ? 'primary' : 'outline'}
            aria-pressed={renderer === r.id}
            onClick={() => {
              begin();
              setRenderer(r.id);
            }}
          >
            {r.label}
          </Button>
        ))}
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            begin();
            setRun((n) => n + 1);
          }}
        >
          Redraw
        </Button>
        <Badge tone="outline">
          {renderer === 'canvas' ? '1 element' : `${count.toLocaleString('en-US')} elements`}
        </Badge>
      </Toolbar>
      <div className="flex flex-wrap gap-2" aria-live="polite">
        <Stat label="Render + commit (measured)" value={<output ref={commitOutput}>none yet</output>} />
        <Stat
          label="Until after next frame (measured, approximate)"
          value={<output ref={frameOutput}>none yet</output>}
        />
      </div>
      {/* dir="ltr": a plot is not mirrored in RTL, so all three renderers agree. */}
      <div
        dir="ltr"
        role="img"
        aria-label={`Scatter plot of ${count.toLocaleString('en-US')} made-up points, drawn with ${renderer}`}
        className="relative overflow-hidden rounded-md border bg-background"
        style={{ width: PLOT_WIDTH, height: PLOT_HEIGHT, maxWidth: '100%' }}
      >
        {renderer === 'dom' ? <DomPoints key={run} points={points} /> : null}
        {renderer === 'svg' ? <SvgPoints key={run} points={points} /> : null}
        {renderer === 'canvas' ? <CanvasPoints key={run} points={points} /> : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Points are made up. Times depend on your computer and are measured live; the second number includes work that
        happens after React finishes, so it is an estimate.
      </p>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>The browser can draw a picture in three common ways. They have very different costs.</p>
      <ul>
        <li>
          <strong>DOM</strong> (<code>div</code>, <code>span</code>): one element per item. Each one has style, layout
          and an accessibility node. Best for text, forms, and up to a few thousand items.
        </li>
        <li>
          <strong>SVG</strong>: one element per shape, but with scalable vector graphics, paths and transforms. Good for
          charts, icons and small graphs (up to a few thousand shapes). Every shape is still a node you can style and
          attach events to.
        </li>
        <li>
          <strong>Canvas</strong>: one element with a bitmap. You draw with commands (<code>fillRect</code>,{' '}
          <code>arc</code>) and the browser forgets the shapes. It draws tens of thousands of items quickly, but you do
          your own hit testing, text, zoom and accessibility.
        </li>
      </ul>
      <h3>How to choose</h3>
      <ol>
        <li>How many items? Under about a thousand: DOM or SVG. Many thousands: canvas (or virtualize the DOM).</li>
        <li>Does each item need events, focus, CSS or screen reader text? Then DOM or SVG.</li>
        <li>Does the picture change every frame (animation, streaming data)? Canvas, because redraw is cheap.</li>
      </ol>
      <Compare
        beforeNote="DOM: every point is a node that React creates, styles and lays out."
        before={`{points.map((p, i) => (
  <div key={i} className="dot"
       style={{ left: p.x + '%', top: p.y + '%' }} />
))} // 20,000 nodes`}
        afterNote="Canvas: one node; a loop paints pixels. Nothing for React to reconcile per point."
        after={`useLayoutEffect(() => {
  const ctx = canvasRef.current?.getContext('2d');
  if (!ctx) return;               // null in jsdom
  for (const p of points) ctx.fillRect(p.x, p.y, 3, 3);
}, [points]);`}
      />
      <CodeBlock
        title="How the demo measures one change"
        code={`// In the handler (not during render):
startedAt.current = performance.now();
setCount(next);

// In a layout effect, after the commit:
const commitMs = performance.now() - startedAt.current;`}
      />
      <h3>Where Atlas uses it</h3>
      <p>
        The identity graph has two renderers behind one interface: React Flow (DOM and SVG, offered up to 2,000 nodes)
        and a canvas renderer with its own camera and hit testing for big graphs. Its FPS meter lets you feel the
        difference. The live dashboard draws its streaming line chart with ECharts and the canvas renderer, and pushes
        new points with <code>setOption</code>, not React state. Small diagrams and tables stay in the DOM, where events
        and accessibility come for free.
      </p>
      <p>
        <strong>Honest note:</strong> this demo does not claim a ratio. Your computer produces the numbers; try 20,000
        points in each renderer and compare.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'performance/canvas-svg-dom',
  track: 'performance',
  title: 'Canvas vs SVG vs DOM',
  summary: 'Draw the same N points as DOM nodes, SVG circles and a canvas, and compare the measured render time.',
  sayIt:
    'DOM and SVG cost one node per item, while canvas is one node and costs only my drawing loop, so I choose by how many things I draw.',
  order: 50,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/lessons/performance/virtualization.lesson.tsx',
      note: 'The other way to handle many rows: render fewer DOM nodes.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/renderers/registry.ts',
      note: 'Two graph renderers (React Flow and canvas), each a lazy chunk with a node limit.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx',
      note: 'The canvas renderer: one element, its own hit testing and keyboard support.',
    },
    {
      path: 'apps/portal/src/features/live-dashboard/components/LiveLineChart.tsx',
      note: 'An ECharts canvas chart fed by setOption from a store subscription.',
    },
  ],
  questions: [
    {
      q: 'When do you choose canvas over SVG or DOM?',
      a: 'I choose canvas when there are many thousands of items, or when the picture changes every frame. A canvas is one element, so there is no per-item style or layout cost. The downside is that I lose events, CSS and accessibility per item, so I must do hit testing and add text alternatives myself. For a few hundred items I prefer SVG or DOM because they are simpler.',
      pocket: 'Canvas for many items or animation; DOM/SVG when items need events and accessibility.',
    },
    {
      q: 'What is the difference between SVG and canvas?',
      a: 'SVG is retained mode: each shape is a DOM node that the browser remembers and can restyle, scale and attach events to. Canvas is immediate mode: you draw pixels and the browser keeps no shapes. SVG scales without blur and is easy to make accessible. Canvas is faster for very large or fast-changing scenes.',
      pocket: 'SVG is retained shapes in the DOM; canvas is immediate-mode pixels.',
    },
    {
      q: 'How would you measure which renderer is faster?',
      a: 'I would not trust a guess. I record performance.now before the change, in the event handler, and read it again in a layout effect after the commit. For paint cost I use the Performance panel, because layout and paint happen after React finishes. I test with realistic data sizes on a real device. Then I choose from the numbers.',
      pocket: 'Time it with performance.now and the Performance panel on real data sizes.',
    },
    {
      q: 'How do you keep a canvas accessible?',
      a: 'A canvas is only pixels, so a screen reader sees nothing. I give it a role and an aria-label that sums up the picture, and I offer the same data in text or in a table. For interaction I add keyboard controls that do the same as the mouse. If items need real focus and labels, I use DOM or SVG instead.',
      pocket: 'Label it, and offer the same data as text, a table and keyboard controls.',
    },
  ],
});

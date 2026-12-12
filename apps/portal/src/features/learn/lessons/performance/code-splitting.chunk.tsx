/**
 * WHAT   The "heavy panel" that the code-splitting lesson loads on demand.
 * WHY    It must live in its own file, because a dynamic `import()` creates one chunk per file.
 * TOPIC  Code splitting: the module that is loaded lazily.
 * HOW    It has a default export (React.lazy needs a default export). Nothing imports it
 *        statically, so the bundler puts it in a separate file.
 * SEE    apps/portal/src/features/learn/lessons/performance/code-splitting.lesson.tsx
 */
import { useState } from 'react';

/** Pure work, so the panel has something to show. The numbers are computed here, not invented. */
function buildSquares(count: number): readonly number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * (i + 1));
}

/**
 * A panel that pretends to be a big feature (a chart, an editor). A real one would import a large library.
 * @example const Panel = lazy(() => import('./code-splitting.chunk.tsx'));
 */
export default function HeavyPanel() {
  const [count, setCount] = useState(5);
  const squares = buildSquares(count);
  return (
    <div className="grid gap-2 rounded-md border bg-background p-3 text-sm">
      <p>
        <strong>Heavy panel loaded.</strong> This component came from its own file, fetched after your click.
      </p>
      <label className="flex items-center gap-2">
        <span>Squares to list</span>
        <input
          type="range"
          min={1}
          max={12}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          aria-label="Squares to list"
        />
      </label>
      <p className="font-mono text-xs">{squares.join(', ')}</p>
    </div>
  );
}

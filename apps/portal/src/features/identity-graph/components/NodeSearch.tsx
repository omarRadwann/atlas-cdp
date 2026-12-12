/**
 * WHAT   `NodeSearch`: a search box over the loaded nodes; choosing a result selects the node
 *        and moves the camera to it ("search and focus").
 * WHY    Finding one email among hundreds of nodes by eye is slow, and impossible by keyboard.
 * TOPIC  The ARIA combobox pattern (input + listbox + aria-activedescendant);
 *        `useDeferredValue` so typing stays fast while 5,000 nodes are filtered.
 * HOW    - The input owns focus; Up/Down move the highlighted option, Enter chooses,
 *          Escape closes. The highlighted option is announced through aria-activedescendant.
 *        - The filter reads a DEFERRED copy of the text: React first paints the new letter,
 *          then filters in a lower-priority render.
 *        - Results come from the pure `searchNodes` (ranked, max 8).
 * TRADE-OFF  A hand-made combobox is more code than the design-system Combobox, but that one
 *        renders every option in a list (fine for 50 fields, not for 5,000 nodes).
 * SAY IT "Combobox: focus stays in the input; aria-activedescendant points at the active option."
 * SEE    apps/portal/src/features/identity-graph/model/search.ts, learn/react-internals/use-deferred-value
 */
import { Input } from '@atlas/ui';
import { Search } from 'lucide-react';
import { useDeferredValue, useId, useMemo, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { NODE_STYLE } from '../model/node-style.ts';
import type { RenderNode } from '../model/render-graph.ts';
import { searchNodes } from '../model/search.ts';

/**
 * Search box that calls `onChoose` with a node id.
 * @example <NodeSearch nodes={renderGraph.nodes} onChoose={(id) => focusNode(id)} />
 */
export function NodeSearch({ nodes, onChoose }: { nodes: readonly RenderNode[]; onChoose: (id: string) => void }) {
  const { t, i18n } = useTranslation('identity-graph');
  const inputId = useId();
  const listId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const deferredText = useDeferredValue(text);
  const hits = useMemo(() => searchNodes(nodes, deferredText, i18n.language), [nodes, deferredText, i18n.language]);
  const showList = open && text.trim() !== '';
  const activeHit = hits[Math.min(active, hits.length - 1)];

  const choose = (id: string) => {
    onChoose(id);
    setOpen(false);
    setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.min(index + 1, Math.max(hits.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && showList && activeHit) {
      event.preventDefault();
      choose(activeHit.node.id);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative w-full sm:w-64">
      <label htmlFor={inputId} className="sr-only">
        {t('search.label')}
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id={inputId}
        type="search"
        role="combobox"
        autoComplete="off"
        aria-expanded={showList && hits.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && activeHit ? `${listId}-${String(activeHit.index)}` : undefined}
        placeholder={t('search.placeholder')}
        className="ps-8"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setOpen(false);
        }}
      />
      <div
        id={listId}
        role="listbox"
        aria-label={t('search.results')}
        hidden={!showList || hits.length === 0}
        className="absolute inset-x-0 top-full z-(--z-dropdown) mt-1 max-h-72 overflow-auto rounded-md border bg-surface p-1 shadow-md"
      >
        {hits.map((hit) => {
          const Icon = NODE_STYLE[hit.node.type].icon;
          const isActive = hit === activeHit;
          return (
            // The input handles the keyboard (combobox pattern); options only need the pointer.
            // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events -- keyboard is handled by the combobox input
            <div
              key={hit.node.id}
              id={`${listId}-${String(hit.index)}`}
              role="option"
              tabIndex={-1}
              aria-selected={isActive}
              className={`flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm ${isActive ? 'bg-muted' : ''}`}
              // WHY mousedown preventDefault: keep focus in the input so onBlur does not close the list first.
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                choose(hit.node.id);
              }}
            >
              <Icon aria-hidden className="size-4 shrink-0" style={{ color: NODE_STYLE[hit.node.type].color }} />
              <span className="min-w-0 flex-1 truncate" dir="auto">
                {hit.node.label}
              </span>
              <span className="text-xs text-muted-foreground">{t(`nodeType.${hit.node.type}`)}</span>
            </div>
          );
        })}
      </div>
      <p
        role="status"
        className={
          showList && hits.length === 0
            ? 'absolute inset-x-0 top-full mt-1 rounded-md border bg-surface px-2 py-1.5 text-sm text-muted-foreground shadow-md'
            : 'sr-only'
        }
      >
        {showList && hits.length === 0 ? t('search.empty') : ''}
      </p>
    </div>
  );
}

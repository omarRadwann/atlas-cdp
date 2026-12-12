/**
 * WHAT   `usePointerDrag`: drag a rule by its handle and drop it before/after another rule or
 *        at the end of any group. Plus the path-key helpers the tree components use.
 * WHY    Reordering and moving rules between groups is faster by mouse or touch. The keyboard
 *        alternative (arrow keys on the same handle) lives in the row component.
 * TOPIC  Pointer events; window listeners with cleanup; hit testing with `elementFromPoint`.
 * HOW    `startDrag` (on pointerdown) stores the session in a ref and adds window listeners.
 *        On pointermove we find the element under the pointer: a `[data-drop-end]` zone means
 *        "end of that group"; a `[data-drop-row]` means "before or after that row", decided by
 *        the vertical middle of the row. On pointerup we call `onDrop`; Escape cancels.
 *        Rows and drop zones carry their parent path as a string key in `data-*` attributes.
 * TRADE-OFF  Hand-written instead of a library like dnd-kit: fewer features (no auto-scroll,
 *        no animation), but every step is visible. HTML5 drag and drop was not used because it
 *        does not work with touch and its events are hard to style.
 * SAY IT "Pointer events cover mouse, pen and touch; the keyboard path is a separate, equal way."
 * SEE    apps/portal/src/features/segments/components/RuleGroupEditor.tsx, learn/react-internals/refs-and-effect-cleanup
 */
import { isPathPrefix, type NodePath } from '@atlas/domain/segments';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

/** `[1, 0]` -> `'1.0'`; the root is `''`. Primitive keys keep memoised props stable. */
export function toPathKey(path: NodePath): string {
  return path.join('.');
}

/** `'1.0'` -> `[1, 0]`. @example fromPathKey('') // [] */
export function fromPathKey(key: string): NodePath {
  return key === '' ? [] : key.split('.').map(Number);
}

export interface DropTarget {
  readonly parentKey: string;
  readonly index: number;
}

export interface DragSession {
  readonly nodeId: string;
  readonly fromKey: string;
  readonly target: DropTarget | null;
}

export interface DragApi {
  readonly drag: DragSession | null;
  readonly startDrag: (event: ReactPointerEvent, nodeId: string, pathKey: string) => void;
}

/** Shares the current drag with all rows and groups of one builder. */
export const DragContext = createContext<DragApi>({ drag: null, startDrag: () => undefined });

/** The drag API of the nearest builder. @example const { drag, startDrag } = useDrag(); */
export function useDrag(): DragApi {
  return use(DragContext);
}

function findDropTarget(x: number, y: number, fromKey: string): DropTarget | null {
  const element = document.elementFromPoint(x, y);
  if (!element) return null;
  let target: DropTarget;
  const end = element.closest<HTMLElement>('[data-drop-end]');
  if (end) {
    target = { parentKey: end.dataset.parentKey ?? '', index: Number(end.dataset.index ?? 0) };
  } else {
    const row = element.closest<HTMLElement>('[data-drop-row]');
    if (!row) return null;
    const rect = row.getBoundingClientRect();
    const after = y > rect.top + rect.height / 2;
    target = { parentKey: row.dataset.parentKey ?? '', index: Number(row.dataset.index ?? 0) + (after ? 1 : 0) };
  }
  // A node cannot be dropped inside itself; hide the indicator instead of failing on drop.
  if (isPathPrefix(fromPathKey(fromKey), fromPathKey(target.parentKey))) return null;
  return target;
}

/**
 * Pointer drag and drop for the rule tree.
 * @example
 * const dragApi = usePointerDrag((from, toParent, index) => actions.move(from, toParent, index));
 * <DragContext value={dragApi}>...</DragContext>
 */
export function usePointerDrag(onDrop: (from: NodePath, toParent: NodePath, index: number) => void): DragApi {
  const [drag, setDrag] = useState<DragSession | null>(null);
  // WHY a ref: window listeners are created once per drag and must read the LATEST session.
  const session = useRef<DragSession | null>(null);
  const stopRef = useRef<() => void>(() => undefined);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  const startDrag = useCallback((event: ReactPointerEvent, nodeId: string, pathKey: string) => {
    if (event.button !== 0) return;
    // Stops text selection while dragging.
    event.preventDefault();
    stopRef.current();
    session.current = { nodeId, fromKey: pathKey, target: null };
    setDrag(session.current);

    const update = (next: DragSession | null) => {
      session.current = next;
      setDrag(next);
    };
    const onMove = (e: PointerEvent) => {
      const current = session.current;
      if (!current) return;
      const target = findDropTarget(e.clientX, e.clientY, current.fromKey);
      const same =
        target?.parentKey === current.target?.parentKey && target?.index === current.target?.index;
      // Only re-render when the target really changed (pointermove fires very often).
      if (!same) update({ ...current, target });
    };
    const onUp = () => {
      const current = session.current;
      stop();
      if (current?.target) {
        onDropRef.current(fromPathKey(current.fromKey), fromPathKey(current.target.parentKey), current.target.index);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop();
    };
    function stop() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', onKey);
      update(null);
      stopRef.current = () => undefined;
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', onKey);
    stopRef.current = stop;
  }, []);

  // PITFALL: unmounting mid-drag would leave window listeners behind without this cleanup.
  useEffect(
    () => () => {
      stopRef.current();
    },
    [],
  );

  // WHY useMemo: this object is a context value; a new object each render re-renders every row.
  return useMemo(() => ({ drag, startDrag }), [drag, startDrag]);
}

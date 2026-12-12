/**
 * WHAT   Keyboard shortcuts for the editor: undo, redo, copy, paste, select all, and Escape.
 * WHY    Power users expect Ctrl/Cmd+Z and friends, and keyboard users need every pointer action
 *        to have a key. React Flow already gives: Tab to a node, Enter to select, arrows to move,
 *        Delete to remove. This hook adds the editor-level keys.
 * TOPIC  Accessibility (keyboard path for every action); event listener cleanup in effects;
 *        not stealing keys from text inputs.
 * HOW    One `keydown` listener on `document`, active only while focus is inside the editor
 *        (`container.contains(event.target)`), and never while typing in an input. The handler
 *        reads the store with `getState()`, so the listener is added once, not on every render.
 * TRADE-OFF  A document listener is simpler than wiring `onKeyDown` on every panel, but we must
 *        check the focus target ourselves. A shortcut library would add a dependency for 6 keys.
 * SAY IT "Global shortcuts belong in one effect with a cleanup, and must ignore key presses inside text fields."
 * SEE    apps/portal/src/features/pipelines/components/PipelineEditor.tsx
 */
import { useEffect, type RefObject } from 'react';
import type { EditorStore } from '../store.ts';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * Installs the editor's keyboard shortcuts while focus is inside `container`.
 * @example useEditorShortcuts(containerRef, store, { onCopied: (n) => announce(n) });
 */
export function useEditorShortcuts(
  container: RefObject<HTMLElement | null>,
  store: EditorStore,
  callbacks: { onCopied: (count: number) => void; onPasted: (count: number) => void },
): void {
  const { onCopied, onPasted } = callbacks;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const root = container.current;
      if (!root || !(event.target instanceof Node) || !root.contains(event.target) || isTyping(event.target)) return;
      const { actions } = store.getState();
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        actions.undo();
      } else if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) {
        event.preventDefault();
        actions.redo();
      } else if (mod && key === 'c') {
        onCopied(actions.copySelection());
      } else if (mod && key === 'v') {
        event.preventDefault();
        onPasted(actions.paste());
      } else if (mod && key === 'a') {
        event.preventDefault();
        actions.selectOnly(store.getState().nodes.map((n) => n.id));
      }
    };
    document.addEventListener('keydown', onKeyDown);
    // Cleanup: without it, every remount would add one more listener (and undo twice).
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [container, store, onCopied, onPasted]);
}

/**
 * WHAT   The Study panel's saved preferences (open or closed, active tab) and its keyboard shortcut.
 * WHY    The panel must stay open while you click through the app and after a reload, so the
 *        state lives in localStorage, not in a component that unmounts.
 * TOPIC  External store + `useSyncExternalStore`; a global keyboard shortcut with cleanup.
 * HOW    `panelPrefs` is a stored value (stored-value.ts). `useStudyPanel()` returns the state and
 *        two actions. `useStudyShortcut()` adds one `keydown` listener on window and removes it in
 *        the effect cleanup.
 *        The shortcut is Alt+Shift+S. Ctrl+K is the command palette; Ctrl+Z/Y are undo/redo in the
 *        editors; Ctrl+Shift+S and Ctrl+S belong to the browser. Alt+Shift+S has no browser
 *        meaning in Chrome, Edge or Firefox. We read `event.code` ('KeyS'), not `event.key`, so it
 *        also works with an Arabic keyboard layout (where the key types 'س').
 * TRADE-OFF  This file is on the first load (the header button needs it), so it stays tiny; the
 *        panel itself is a lazy chunk.
 * SAY IT "UI preferences that must survive a reload live in localStorage behind an external store."
 * SEE    apps/portal/src/shell/AppLayout.tsx, apps/portal/src/study/LazyStudyPanel.tsx
 */
import { useCallback, useEffect, useRef } from 'react';
import { createStoredValue, useStoredValue } from './stored-value.ts';

export const STUDY_TABS = ['page', 'requests', 'interview'] as const;
export type StudyTab = (typeof STUDY_TABS)[number];

export interface StudyPanelPrefs {
  readonly open: boolean;
  readonly tab: StudyTab;
}

/** Shown on the button and in docs. */
export const STUDY_SHORTCUT_LABEL = 'Alt+Shift+S';
export const PANEL_STORAGE_KEY = 'atlas.study.panel.v1';
/** The id of the header toggle button (the panel returns focus to it when it closes). */
export const STUDY_TOGGLE_ID = 'study-toggle';

const DEFAULT_PREFS: StudyPanelPrefs = { open: false, tab: 'page' };

function isTab(value: unknown): value is StudyTab {
  return typeof value === 'string' && (STUDY_TABS as readonly string[]).includes(value);
}

/** Validates saved prefs: `unknown` in, a safe value out. @example parsePrefs({ open: true }) */
export function parsePrefs(raw: unknown): StudyPanelPrefs {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_PREFS;
  const open = 'open' in raw && raw.open === true;
  const tab = 'tab' in raw && isTab(raw.tab) ? raw.tab : 'page';
  return { open, tab };
}

/** The app's one panel-preferences store. */
export const panelPrefs = createStoredValue(PANEL_STORAGE_KEY, parsePrefs, DEFAULT_PREFS);

/**
 * The panel state and its actions.
 * @example const { open, tab, setOpen, setTab } = useStudyPanel();
 */
export function useStudyPanel() {
  const prefs = useStoredValue(panelPrefs);
  const setOpen = useCallback((open: boolean) => {
    panelPrefs.set({ ...panelPrefs.getSnapshot(), open });
  }, []);
  const setTab = useCallback((tab: StudyTab) => {
    panelPrefs.set({ ...panelPrefs.getSnapshot(), tab });
  }, []);
  return { ...prefs, setOpen, setTab };
}

/**
 * Is this key press the Study shortcut (Alt+Shift+S)?
 * @example isStudyShortcut(new KeyboardEvent('keydown', { code: 'KeyS', altKey: true, shiftKey: true }))
 */
export function isStudyShortcut(event: Pick<KeyboardEvent, 'code' | 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey'>) {
  return event.code === 'KeyS' && event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey;
}

/**
 * Calls `onToggle` when the user presses Alt+Shift+S anywhere in the app.
 * WHY a ref: the listener is added once; a new `onToggle` each render does not re-add it.
 * @example useStudyShortcut(() => setOpen(!open));
 */
export function useStudyShortcut(onToggle: () => void): void {
  const latest = useRef(onToggle);
  useEffect(() => {
    latest.current = onToggle;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isStudyShortcut(event)) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', onKeyDown);
    // PITFALL: without this cleanup, Strict Mode's second mount adds a second listener and one
    // key press toggles twice (open, then closed again).
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}

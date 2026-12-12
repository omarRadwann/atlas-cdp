/**
 * WHAT   The "Study" button in the shell header that opens and closes the Study panel.
 * TOPIC  Disclosure buttons (`aria-expanded`, `aria-controls`); `aria-keyshortcuts`.
 * WHY    The panel needs one obvious, keyboard-reachable switch, and the shortcut must be
 *        discoverable (shown on wide screens and announced by screen readers).
 * HOW    `aria-controls` is set only while the panel exists, so it never points at a missing id.
 * SEE    apps/portal/src/study/panel-state.ts
 */
import { Button, Kbd } from '@atlas/ui';
import { GraduationCap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { STUDY_SHORTCUT_LABEL, STUDY_TOGGLE_ID } from './panel-state.ts';

/**
 * The header toggle.
 * @example <StudyToggleButton open={open} onToggle={() => setOpen(!open)} />
 */
export function StudyToggleButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <Button
      id={STUDY_TOGGLE_ID}
      variant={open ? 'secondary' : 'outline'}
      size="sm"
      aria-expanded={open}
      aria-controls={open ? 'study-panel' : undefined}
      aria-keyshortcuts={STUDY_SHORTCUT_LABEL}
      title={t('study.toggleTitle', { shortcut: STUDY_SHORTCUT_LABEL })}
      onClick={onToggle}
    >
      <GraduationCap aria-hidden />
      {/* sr-only on phones: the name stays "Study" while only the icon shows. */}
      <span className="sr-only sm:not-sr-only">{t('study.toggle')}</span>
      {/* aria-hidden: aria-keyshortcuts already announces it; it must not change the name. */}
      <Kbd aria-hidden className="hidden xl:inline-flex">
        {STUDY_SHORTCUT_LABEL}
      </Kbd>
    </Button>
  );
}

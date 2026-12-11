/**
 * WHAT   The side navigation built from the visible feature manifests.
 * WHY    The nav must hide what the role cannot use, and must update when the role or flags change.
 * TOPIC  Data-driven navigation; `NavLink` active state; landmarks.
 * HOW    A `nav` landmark with a list of `NavLink`s. NavLink sets `aria-current="page"` on the
 *        active link, which we also use for styling. Icons are decorative (`aria-hidden`).
 *        Logical classes (`ps-`, `border-e`) make the sidebar flip in Arabic.
 * SEE    apps/portal/src/shell/use-visible-features.ts
 * TRADE-OFF  A data-driven nav is less flexible than hand-written links, but it can never show a forbidden product.
 * SAY IT "NavLink gives aria-current for free; style the active link from it."
 */
import { cn } from '@atlas/ui';
import { House } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { useVisibleFeatures } from './use-visible-features.ts';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4',
    isActive && 'bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft',
  );

/** Main navigation list. @example <Sidebar onNavigate={closeSheet} /> */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const visible = useVisibleFeatures();
  return (
    <nav aria-label={t('nav.label')} className="grid gap-1">
      <NavLink to="/" end className={linkClass} onClick={onNavigate}>
        <House aria-hidden />
        {t('nav.home')}
      </NavLink>
      <p className="mt-4 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('nav.products')}
      </p>
      <ul className="grid gap-1">
        {visible.map((feature) => (
          <li key={feature.id}>
            <NavLink to={feature.path} className={linkClass} onClick={onNavigate}>
              <feature.icon aria-hidden />
              {t(feature.titleKey)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

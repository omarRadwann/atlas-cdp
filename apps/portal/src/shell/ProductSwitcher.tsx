/**
 * WHAT   The product switcher: a menu in the header to jump between products.
 * WHY    The job description asks for a multi-product portal; the switcher is its entry point.
 * TOPIC  DropdownMenu with links (`asChild`); derived lists.
 * HOW    Items come from the visible features; each item renders a router `Link` through
 *        `asChild`, so it is a real link (middle-click and "open in new tab" work).
 * SEE    apps/portal/src/shell/use-visible-features.ts
 * TRADE-OFF  A menu hides the list behind a click; the sidebar shows it permanently on wide screens.
 * SAY IT "Use real links for navigation, even inside menus."
 */
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@atlas/ui';
import { ChevronsUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useVisibleFeatures } from './use-visible-features.ts';

/** Header product menu. @example <ProductSwitcher /> */
export function ProductSwitcher() {
  const { t } = useTranslation();
  const visible = useVisibleFeatures();
  const { pathname } = useLocation();
  const current = visible.find((f) => pathname === f.path || pathname.startsWith(`${f.path}/`));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* WHY no aria-label: the name must contain the visible text (WCAG 2.5.3, "label in
            name"), so speech users can say what they see. The sr-only prefix adds context. */}
        <Button variant="ghost" size="sm">
          {current ? <current.icon aria-hidden /> : null}
          <span className="sr-only">{t('shell.product')}: </span>
          <span className="max-sm:sr-only">{current ? t(current.titleKey) : t('nav.products')}</span>
          <ChevronsUpDown aria-hidden className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{t('nav.products')}</DropdownMenuLabel>
        {visible.map((feature) => (
          <DropdownMenuItem key={feature.id} asChild>
            <Link to={feature.path}>
              <feature.icon aria-hidden />
              {t(feature.titleKey)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * WHAT   Status pages: 404 (not found or feature switched off) and 403 (no permission).
 * WHY    A clear message is better than an empty page; it also tells the reader WHY.
 * TOPIC  Error and empty states; guards.
 * HOW    Plain components used by the router (`*` route) and by the guards.
 *        Headings are real <h1>s so each page has a correct outline.
 * SEE    apps/portal/src/app/guards/guards.tsx
 * TRADE-OFF  Rendering 403 in place keeps the URL; a redirect to /forbidden would lose where the user was.
 * SAY IT "Explain why a page is blocked: no access, switched off, or not found."
 */
import type { FlagKey } from '@atlas/domain';
import { Button, EmptyState } from '@atlas/ui';
import { SearchX, ShieldBan } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAppSelector } from '@/app/store/hooks.ts';

function HomeButton() {
  const { t } = useTranslation();
  return (
    <Button asChild variant="outline">
      <Link to="/">{t('errors.goHome')}</Link>
    </Button>
  );
}

/** 404, or "switched off" for a disabled feature flag. @example <NotFoundPage /> */
export function NotFoundPage({ variant = 'not-found', flag }: { variant?: 'not-found' | 'flag-off'; flag?: FlagKey }) {
  const { t } = useTranslation();
  const flagOff = variant === 'flag-off';
  return (
    <section className="grid gap-4">
      <h1 className="text-2xl font-semibold">{flagOff ? t('errors.flagOffTitle') : t('errors.notFoundTitle')}</h1>
      <EmptyState
        icon={<SearchX />}
        title={flagOff ? t('errors.flagOffTitle') : t('errors.notFoundTitle')}
        description={flagOff ? t('errors.flagOffBody', { flag }) : t('errors.notFoundBody')}
        action={<HomeButton />}
      />
    </section>
  );
}

/** 403 page for a missing permission. @example <ForbiddenPage permission="pipelines:read" /> */
export function ForbiddenPage({ permission }: { permission: string }) {
  const { t } = useTranslation();
  const role = useAppSelector((state) => state.session.user?.role ?? 'viewer');
  return (
    <section className="grid gap-4">
      <h1 className="text-2xl font-semibold">{t('errors.forbiddenTitle')}</h1>
      <EmptyState
        icon={<ShieldBan />}
        title={t('errors.forbiddenTitle')}
        description={t('errors.forbiddenBody', { role: t(`roles.${role}`), permission })}
        action={<HomeButton />}
      />
    </section>
  );
}

/** The /forbidden route (reads `?permission=`). @example <ForbiddenRoute /> */
export function ForbiddenRoute() {
  const permission = new URLSearchParams(window.location.search).get('permission') ?? '';
  return <ForbiddenPage permission={permission} />;
}

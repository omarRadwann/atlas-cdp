/**
 * WHAT   The "Mock data, served in your browser" badge.
 * WHY    Honesty rule: the app must say clearly that data is invented and the back end is a
 *        mock running in the page.
 * TOPIC  Transparency; tooltips with an accessible fallback.
 * HOW    The badge text is always visible; the tooltip adds the longer explanation.
 * SEE    packages/mock-server/src/browser.ts
 * TRADE-OFF  A permanent badge takes space, but honesty about mock data matters more here.
 * SAY IT "Tell users when data is not real."
 */
import { Badge, Tooltip } from '@atlas/ui';
import { FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The mock-data badge. @example <MockBadge /> */
export function MockBadge() {
  const { t } = useTranslation();
  return (
    <Tooltip content={t('mock.explain')}>
      <Badge tone="warning" tabIndex={0} className="cursor-help">
        <FlaskConical className="size-3.5" aria-hidden />
        {t('mock.badge')}
      </Badge>
    </Tooltip>
  );
}

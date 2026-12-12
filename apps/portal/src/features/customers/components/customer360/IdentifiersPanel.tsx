/**
 * WHAT   `IdentifiersPanel`: every way we recognise this person (email, phone, devices, cookies,
 *        loyalty id), masked when the role lacks `pii:read`.
 * WHY    This is the core idea of a CDP: one person, many identifiers. It also shows privacy in
 *        practice: the server masks values, the UI only explains why.
 * TOPIC  Discriminated unions in JSX (narrowing on `type`); PII masking is server-side.
 * HOW    Each identifier is rendered by its `type`. Only `device` has `platform`; TypeScript lets
 *        us read it only inside the `device` branch. A badge explains masking for roles without
 *        `pii:read`; the masked text itself came from the server.
 * TRADE-OFF  We never "unmask" in the browser; a role that needs real values must ask the server.
 * SAY IT "The server masks; the UI just tells the user why they see dots."
 * SEE    packages/mock-server/src/middleware/pii.ts, packages/domain/src/entities/customer.ts
 */
import type { Identifier } from '@atlas/domain';
import { Badge } from '@atlas/ui';
import { Cookie, Fingerprint, Mail, Phone, Smartphone, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useHasPermission } from '@/app/store/hooks.ts';
import { useCustomer } from '../../hooks/useCustomer.ts';
import { formatters } from '../../lib/format.ts';

const ICONS = {
  email: Mail,
  phone: Phone,
  device: Smartphone,
  cookie: Cookie,
  loyaltyId: Fingerprint,
} as const satisfies Record<Identifier['type'], LucideIcon>;

/**
 * List of identifiers for one customer.
 * @example <IdentifiersPanel customerId="cus_000042" />
 */
export function IdentifiersPanel({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation('customers');
  const customer = useCustomer(customerId);
  const canSeePii = useHasPermission('pii:read');
  const format = formatters(i18n.language);

  return (
    <div className="grid gap-3">
      {canSeePii ? null : (
        <p className="text-sm text-muted-foreground">
          <Badge tone="warning">{t('pii.masked')}</Badge> {t('pii.explain')}
        </p>
      )}
      <ul className="grid gap-2">
        {customer.identifiers.map((identifier) => {
          const Icon = ICONS[identifier.type];
          return (
            <li key={identifier.id} className="flex items-center gap-3 rounded-md border px-3 py-2">
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="grid min-w-0 flex-1">
                <span className="text-xs text-muted-foreground">
                  {t(`identifiers.${identifier.type}`)}
                  {/* Narrowing: `platform` exists only on the device variant. */}
                  {identifier.type === 'device' ? ` · ${t(`identifiers.platforms.${identifier.platform}`)}` : null}
                </span>
                {/* WHY dir="ltr": ids, emails and phone numbers are Latin; they must not reorder in RTL. */}
                <span dir="ltr" className="truncate text-start font-mono text-sm">
                  {identifier.value}
                </span>
              </div>
              <span className="text-xs text-muted-foreground">
                {t('identifiers.firstSeen', { date: format.date(identifier.firstSeenAt) })}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

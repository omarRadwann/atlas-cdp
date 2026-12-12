/**
 * WHAT   `ProfileHeader`: name, tier, city, lifetime value and dates at the top of Customer 360,
 *        plus the link to this customer's identity graph.
 * WHY    The first thing a marketer needs: who is this and how valuable are they.
 * TOPIC  Suspense consumer; `Intl` formatting; permission-aware links; `<dl>` for label/value pairs.
 * HOW    Reads the customer with `useCustomer` (suspends until loaded). Values use `Intl` in the
 *        current language. The identity link shows only for roles with `identity:read`.
 * TRADE-OFF  The page `<h1>` lives here, so it appears only after the customer loads; the
 *        route shows a generic title until then.
 * SAY IT "A description list is the semantic HTML for label/value pairs."
 * SEE    apps/portal/src/features/customers/routes/Customer360Route.tsx
 */
import { Button } from '@atlas/ui';
import { Network } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { identityPath } from '@/features/identity-graph/index.ts';
import { Link } from 'react-router';
import { useHasPermission } from '@/app/store/hooks.ts';
import { useCustomer } from '../../hooks/useCustomer.ts';
import { formatters } from '../../lib/format.ts';
import { TierBadge } from '../TierBadge.tsx';

/**
 * Profile summary with the identity-graph link.
 * @example <ProfileHeader customerId="cus_000042" />
 */
export function ProfileHeader({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation('customers');
  const customer = useCustomer(customerId);
  const canSeeGraph = useHasPermission('identity:read');
  const format = formatters(i18n.language);

  const facts = [
    { label: t('profile.city'), value: `${customer.city}, ${customer.country}` },
    { label: t('profile.lifetimeValue'), value: format.money(customer.lifetimeValue) },
    { label: t('profile.customerSince'), value: format.date(customer.createdAt) },
    { label: t('profile.lastSeen'), value: format.date(customer.lastSeenAt) },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">
          {customer.firstName} {customer.lastName}
        </h1>
        <TierBadge tier={customer.tier} />
        <span className="font-mono text-xs text-muted-foreground">{customer.id}</span>
        {canSeeGraph ? (
          <Button asChild variant="outline" size="sm" className="ms-auto">
            {/* The identity-graph feature owns this route; we only link to it. */}
            <Link to={identityPath(customer.id)}>
              <Network aria-hidden />
              {t('profile.identityGraph')}
            </Link>
          </Button>
        ) : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label} className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">{fact.label}</dt>
            <dd className="font-medium tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

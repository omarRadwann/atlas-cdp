/**
 * WHAT   `TierBadge`: a coloured badge for a customer's loyalty tier.
 * TOPIC  Mapping a union type to design-system variants with a typed lookup table.
 * HOW    `satisfies Record<CustomerTier, ...>` makes the compiler check that every tier has a tone.
 */
import type { CustomerTier } from '@atlas/domain';
import { Badge } from '@atlas/ui';
import { useTranslation } from 'react-i18next';

const TONE = {
  bronze: 'neutral',
  silver: 'outline',
  gold: 'warning',
  platinum: 'primary',
} as const satisfies Record<CustomerTier, 'neutral' | 'outline' | 'warning' | 'primary'>;

/** Badge for a tier, translated. @example <TierBadge tier="gold" /> */
export function TierBadge({ tier }: { tier: CustomerTier }) {
  const { t } = useTranslation('customers');
  return <Badge tone={TONE[tier]}>{t(`tiers.${tier}`)}</Badge>;
}

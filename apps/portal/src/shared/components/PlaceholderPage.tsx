/**
 * WHAT   A placeholder page for features that Stage 2 will build.
 * WHY    The navigation, permissions and routing work from day one, so later builders only
 *        replace the page content inside their own folder.
 * TOPIC  Incremental delivery; i18n namespaces per feature.
 * HOW    Reads the feature's own namespace (`title`, `description`) and the shared `common` one.
 * SEE    apps/portal/src/features/customers/routes/CustomerListRoute.tsx
 * TRADE-OFF  A shared placeholder is throw-away code; it is tiny and replaced in Stage 2.
 * SAY IT "Ship the skeleton first so parallel teams can work inside it."
 */
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@atlas/ui';
import { useTranslation } from 'react-i18next';

/**
 * Shows the feature title and a "coming soon" note.
 * @example
 * export function Component() { return <PlaceholderPage featureId="customers" /> }
 */
export function PlaceholderPage({ featureId }: { featureId: string }) {
  const { t } = useTranslation([featureId, 'common']);
  return (
    <section aria-labelledby="page-title" className="grid gap-4">
      <h1 id="page-title" className="text-2xl font-semibold">
        {t('title', { ns: featureId })}
      </h1>
      <Card>
        <CardHeader>
          <CardTitle as="h2">{t('placeholder.heading', { ns: 'common' })}</CardTitle>
          <CardDescription>{t('description', { ns: featureId })}</CardDescription>
        </CardHeader>
        <CardContent>
          <Badge tone="primary">{t('placeholder.badge', { ns: 'common' })}</Badge>
        </CardContent>
      </Card>
    </section>
  );
}

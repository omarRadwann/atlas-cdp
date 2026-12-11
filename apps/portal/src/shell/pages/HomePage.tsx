/**
 * WHAT   The home page: one card per product the user may use.
 * WHY    A clear starting point that also shows the permission model at work.
 * TOPIC  Derived lists; links with prefetch on intent.
 * HOW    Cards come from `useVisibleFeatures`. Each card links to the product; the link
 *        text names the product, so screen-reader users hear "Open Customers", not "Open".
 * SEE    apps/portal/src/shell/use-visible-features.ts
 * TRADE-OFF  Prefetching on hover costs some bandwidth for links the user may not click.
 * SAY IT "The home page is derived from the same manifests as the nav, so they cannot disagree."
 */
import { Button, Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@atlas/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAppSelector } from '@/app/store/hooks.ts';
import { useVisibleFeatures } from '../use-visible-features.ts';

/** Home route component. @example { index: true, lazy: () => import('./HomePage') } */
export function Component() {
  const { t } = useTranslation();
  const user = useAppSelector((state) => state.session.user);
  const visible = useVisibleFeatures();
  return (
    <section aria-labelledby="home-title" className="grid gap-6">
      <div className="grid gap-1">
        <h1 id="home-title" className="text-2xl font-semibold">
          {t('home.title', { name: user?.name ?? '' })}
        </h1>
        <p className="text-muted-foreground">{t('home.intro')}</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((feature) => (
          <li key={feature.id}>
            <Card className="flex h-full flex-col">
              <CardHeader className="flex-1">
                <feature.icon className="mb-2 size-6 text-primary" aria-hidden />
                <CardTitle as="h2">{t(feature.titleKey)}</CardTitle>
                <CardDescription>{t(feature.descriptionKey)}</CardDescription>
              </CardHeader>
              <CardFooter>
                <Button asChild variant="outline" size="sm">
                  <Link to={feature.path} prefetch="intent">
                    {t('home.open', { name: t(feature.titleKey) })}
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

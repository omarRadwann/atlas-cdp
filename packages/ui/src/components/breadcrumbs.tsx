/**
 * WHAT   `Breadcrumbs`: shows where the page sits in the hierarchy.
 * TOPIC  Accessibility: landmarks and `aria-current`.
 * HOW    A `nav` landmark with an ordered list; the last item has `aria-current="page"`.
 *        Links are rendered by a `renderLink` prop, so the design system does not depend on
 *        the router (dependency inversion).
 *        Separators are chevrons that flip in RTL.
 * SAY IT "The UI package takes a render function for links, so it never imports the router."
 * SEE    learn/solid/dependency-inversion
 * WHY    Users and screen readers need to know where a page sits.
 * TRADE-OFF  A render prop for links is one more prop, but the UI package stays router-free.
 */
import { ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';

export interface Crumb {
  label: string;
  href?: string;
}

export interface BreadcrumbsProps {
  items: readonly Crumb[];
  label?: string;
  renderLink?: (crumb: Required<Crumb>) => ReactNode;
}

const defaultLink = (crumb: Required<Crumb>) => (
  <a href={crumb.href} className="hover:text-foreground hover:underline">
    {crumb.label}
  </a>
);

/** A breadcrumb trail. @example <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Customers' }]} /> */
export function Breadcrumbs({ items, label = 'Breadcrumb', renderLink = defaultLink }: BreadcrumbsProps) {
  return (
    <nav aria-label={label}>
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <Fragment key={`${item.label}-${String(index)}`}>
              <li>
                {last || item.href === undefined ? (
                  <span aria-current={last ? 'page' : undefined} className={last ? 'text-foreground' : undefined}>
                    {item.label}
                  </span>
                ) : (
                  renderLink({ label: item.label, href: item.href })
                )}
              </li>
              {last ? null : (
                <li aria-hidden className="[&_svg]:size-3.5 rtl:[&_svg]:-scale-x-100">
                  <ChevronRight />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

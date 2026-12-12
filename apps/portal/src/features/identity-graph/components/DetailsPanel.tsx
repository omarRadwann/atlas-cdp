/**
 * WHAT   `DetailsPanel`: the side panel for the selected node: its type, facts, links (with
 *        confidence and source) and the actions the page allows.
 * WHY    The graph shows shape; the panel shows facts. It is also the keyboard-friendly way
 *        to act on a node (expand, merge, split) and to jump to a neighbour.
 * TOPIC  View component (props in, events out); composition with an `actions` slot;
 *        empty state; long lists capped with a "more" line.
 * HOW    The page builds a small view model (`DetailsView`) for whichever renderer is active,
 *        so the panel knows nothing about React Flow, the canvas or the API. Clicking a link
 *        calls `onFocusNode`, which selects that node and moves the camera.
 * TRADE-OFF  A view model is one more mapping step, but it lets the neighbourhood page and
 *        the sample page share this panel although their data shapes differ.
 * SAY IT "The panel is a pure view: the page maps its data to a small view model and passes actions in."
 * SEE    apps/portal/src/features/identity-graph/routes/NeighbourhoodRoute.tsx
 */
import type { IdentityNodeType, MatchSource } from '@atlas/domain/identity-graph';
import { Badge, EmptyState } from '@atlas/ui';
import { MousePointerClick } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NODE_STYLE, WEAK_LINK, formatConfidence } from '../model/node-style.ts';

export interface DetailsLink {
  readonly id: string;
  readonly label: string;
  readonly type: IdentityNodeType;
  readonly confidence: number;
  readonly source?: MatchSource | undefined;
}

export interface DetailsView {
  readonly id: string;
  readonly label: string;
  readonly type: IdentityNodeType;
  readonly facts: readonly { readonly term: string; readonly value: string }[];
  readonly links: readonly DetailsLink[];
}

/** How many links the panel lists before "and N more". */
const LINK_LIMIT = 30;

/**
 * Side panel for the selected node.
 * @example <DetailsPanel view={view} onFocusNode={focus} actions={<Button>Expand</Button>} />
 */
export function DetailsPanel({
  view,
  onFocusNode,
  actions,
}: {
  view: DetailsView | null;
  onFocusNode: (id: string) => void;
  actions?: ReactNode;
}) {
  const { t, i18n } = useTranslation('identity-graph');
  if (!view) {
    return (
      <aside aria-label={t('details.title')} className="p-3">
        <EmptyState icon={<MousePointerClick />} title={t('details.emptyTitle')} description={t('details.emptyHint')} />
      </aside>
    );
  }
  const style = NODE_STYLE[view.type];
  const Icon = style.icon;
  const shown = view.links.slice(0, LINK_LIMIT);
  return (
    <aside aria-labelledby="identity-details-title" className="grid content-start gap-4 p-4">
      <header className="grid gap-1">
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Icon aria-hidden className="size-4" style={{ color: style.color }} />
          {t(`nodeType.${view.type}`)}
        </p>
        <h2 id="identity-details-title" className="text-lg font-semibold break-all" dir="auto">
          {view.label}
        </h2>
      </header>

      {view.facts.length > 0 ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {view.facts.map((fact) => (
            <div key={fact.term} className="contents">
              <dt className="text-muted-foreground">{fact.term}</dt>
              <dd className="break-all" dir="auto">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}

      <section aria-labelledby="identity-details-links" className="grid gap-2">
        <h3 id="identity-details-links" className="text-sm font-medium">
          {t('details.links', { count: view.links.length })}
        </h3>
        {view.links.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('details.noLinks')}</p>
        ) : (
          <ul className="grid gap-1">
            {shown.map((link) => {
              const LinkIcon = NODE_STYLE[link.type].icon;
              return (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onFocusNode(link.id);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <LinkIcon aria-hidden className="size-4 shrink-0" style={{ color: NODE_STYLE[link.type].color }} />
                    <span className="min-w-0 flex-1 truncate" dir="auto">
                      {link.label}
                    </span>
                    {link.source ? (
                      <span className="hidden text-xs text-muted-foreground sm:inline">
                        {t(`source.${link.source}`)}
                      </span>
                    ) : null}
                    <Badge tone={link.confidence < WEAK_LINK ? 'warning' : 'success'}>
                      {formatConfidence(link.confidence, i18n.language)}
                    </Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {view.links.length > LINK_LIMIT ? (
          <p className="text-xs text-muted-foreground">
            {t('details.more', { count: view.links.length - LINK_LIMIT })}
          </p>
        ) : null}
      </section>
    </aside>
  );
}

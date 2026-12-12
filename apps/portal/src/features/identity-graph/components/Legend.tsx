/**
 * WHAT   `Legend`: what each node colour, shape and icon means, and what a dashed link means.
 * WHY    A graph without a legend is a puzzle. Showing shape AND colour AND text makes the
 *        legend usable for colour-blind readers too.
 * TOPIC  Accessibility (not colour alone); small inline SVG drawn from the same style table
 *        as the canvas, so the legend can never disagree with the drawing.
 * HOW    Maps `NODE_TYPES_IN_ORDER` to a list item with a tiny SVG shape and the translated name.
 * TRADE-OFF  Inline SVG per item is a little markup; an icon font would be smaller but is
 *        harder to keep in sync with the canvas shapes.
 * SAY IT "The legend is generated from the same style table the renderers use."
 * SEE    apps/portal/src/features/identity-graph/model/node-style.ts
 */
import { useTranslation } from 'react-i18next';
import { NODE_STYLE, NODE_TYPES_IN_ORDER, type NodeShape } from '../model/node-style.ts';

const SHAPE_PATH: Record<NodeShape, string> = {
  circle: 'M12 4a8 8 0 1 0 0.001 0Z',
  square: 'M5 5h14v14H5Z',
  diamond: 'M12 3l9 9-9 9-9-9Z',
  triangle: 'M12 4l9 16H3Z',
  hexagon: 'M20 12l-4 7H8l-4-7 4-7h8Z',
  pill: 'M8 7h8a5 5 0 0 1 0 10H8a5 5 0 0 1 0-10Z',
};

/**
 * The node-type and link legend.
 * @example <Legend />
 */
export function Legend() {
  const { t } = useTranslation('identity-graph');
  return (
    <section
      aria-label={t('legend.title')}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground"
    >
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {NODE_TYPES_IN_ORDER.map((type) => (
          <li key={type} className="flex items-center gap-1">
            <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden>
              <path d={SHAPE_PATH[NODE_STYLE[type].shape]} fill={NODE_STYLE[type].color} />
            </svg>
            {t(`nodeType.${type}`)}
          </li>
        ))}
      </ul>
      <span className="flex items-center gap-1">
        <svg viewBox="0 0 24 4" className="h-1 w-6" aria-hidden>
          <line x1="0" y1="2" x2="24" y2="2" stroke="currentColor" strokeWidth="2" />
        </svg>
        {t('legend.sure')}
      </span>
      <span className="flex items-center gap-1">
        <svg viewBox="0 0 24 4" className="h-1 w-6" aria-hidden>
          <line x1="0" y1="2" x2="24" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" />
        </svg>
        {t('legend.weak')}
      </span>
    </section>
  );
}

/**
 * WHAT   Runtime brand colour (white-label): set one colour, and the palette follows.
 * WHY    A CDP is often sold to many companies who want their own colour. Rebuilding CSS per
 *        customer does not scale; changing one CSS variable at run time does.
 * TOPIC  Design tokens; theming with CSS variables; colour contrast (WCAG).
 * HOW    `applyBrandColor('#0f766e')` sets `--brand` on the root element. The CSS derives the
 *        lighter and darker shades from it with `color-mix()`. We also pick black or white
 *        text for the brand background by measuring contrast, so text stays readable (4.5:1).
 *        On any other element it also adds the `brand-scope` class (see tokens.css), so the derived
 *        tokens are recomputed there and only that subtree changes colour.
 * TRADE-OFF  Derived shades are approximate; a designer-made palette per brand looks better.
 * SAY IT "Tokens are CSS variables, so a theme or a brand is one variable change, not a rebuild."
 * SEE    packages/ui/src/styles/tokens.css, learn/design-system/theming
 */

/** Default brand colour (indigo). */
export const DEFAULT_BRAND_COLOR = '#4f46e5';

function channel(hex: string, start: number): number {
  return Number.parseInt(hex.slice(start, start + 2), 16) / 255;
}

/**
 * Relative luminance of a #rrggbb colour (WCAG 2.1 formula).
 * @example relativeLuminance('#ffffff') // 1
 */
export function relativeLuminance(hex: string): number {
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(channel(hex, 1)) + 0.7152 * linear(channel(hex, 3)) + 0.0722 * linear(channel(hex, 5));
}

/**
 * Contrast ratio between two #rrggbb colours (1 to 21).
 * @example contrastRatio('#000000', '#ffffff') // 21
 */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Black or white, whichever reads better on the given background.
 * @example readableForeground('#fde047') // '#0f172a'
 */
export function readableForeground(background: string): '#ffffff' | '#0f172a' {
  return contrastRatio(background, '#ffffff') >= contrastRatio(background, '#0f172a') ? '#ffffff' : '#0f172a';
}

/** True for a #rrggbb string. @example isHexColor('#4f46e5') // true */
export function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value);
}

/** Class that makes an element a brand scope (declared in packages/ui/src/styles/tokens.css). */
export const BRAND_SCOPE_CLASS = 'brand-scope';

/**
 * Sets the brand colour on an element (the root by default). Invalid colours are ignored.
 * On an element other than <html>, it also marks the element as a brand scope, so only that
 * element and its children change colour.
 * WHY the class: `--primary: var(--brand)` is resolved where it is declared. Without a scope rule
 * that re-declares it on this element, the children would keep the colour from :root.
 * @example
 * applyBrandColor('#0f766e'); // the whole app
 * applyBrandColor('#f59e0b', previewElement); // only the preview box
 */
export function applyBrandColor(color: string, element: HTMLElement = document.documentElement): void {
  if (!isHexColor(color)) return;
  if (element !== element.ownerDocument.documentElement) element.classList.add(BRAND_SCOPE_CLASS);
  element.style.setProperty('--brand', color);
  element.style.setProperty('--brand-foreground', readableForeground(color));
}

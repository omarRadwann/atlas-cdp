/**
 * WHAT   Unit tests for the brand colour helpers (contrast maths).
 * TOPIC  Testing: pure functions; WCAG contrast.
 */
import { describe, expect, it } from 'vitest';
import { applyBrandColor, BRAND_SCOPE_CLASS, contrastRatio, isHexColor, readableForeground } from './brand.ts';

describe('brand helpers', () => {
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });
  it('picks a readable foreground', () => {
    expect(readableForeground('#4f46e5')).toBe('#ffffff');
    expect(readableForeground('#fde047')).toBe('#0f172a');
  });
  it('validates and applies colours', () => {
    expect(isHexColor('#12ab9F')).toBe(true);
    expect(isHexColor('red')).toBe(false);
    const el = document.createElement('div');
    applyBrandColor('#fde047', el);
    expect(el.style.getPropertyValue('--brand')).toBe('#fde047');
    expect(el.style.getPropertyValue('--brand-foreground')).toBe('#0f172a');
    applyBrandColor('nope', el);
    expect(el.style.getPropertyValue('--brand')).toBe('#fde047');
  });
  it('marks a non-root element as a brand scope, but never <html>', () => {
    const el = document.createElement('div');
    applyBrandColor('#0f766e', el);
    // The scope class makes tokens.css re-declare --primary and the shades on this element.
    expect(el.classList.contains(BRAND_SCOPE_CLASS)).toBe(true);
    applyBrandColor('#0f766e');
    expect(document.documentElement.classList.contains(BRAND_SCOPE_CLASS)).toBe(false);
    document.documentElement.style.removeProperty('--brand');
    document.documentElement.style.removeProperty('--brand-foreground');
    const ignored = document.createElement('div');
    applyBrandColor('nope', ignored);
    expect(ignored.classList.contains(BRAND_SCOPE_CLASS)).toBe(false);
  });
});

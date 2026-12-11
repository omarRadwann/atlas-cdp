/**
 * WHAT   Unit tests for the brand colour helpers (contrast maths).
 * TOPIC  Testing: pure functions; WCAG contrast.
 */
import { describe, expect, it } from 'vitest';
import { applyBrandColor, contrastRatio, isHexColor, readableForeground } from './brand.ts';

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
});

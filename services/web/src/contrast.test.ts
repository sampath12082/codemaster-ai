import { describe, expect, it } from 'vitest';
import { contrastRatio, ratioLabel } from './contrast';

describe('contrast', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(ratioLabel('#777777', '#ffffff')).toBe('4.5:1');
  });
  it('is symmetric', () => {
    expect(contrastRatio('#f5a524', '#0e1220')).toBeCloseTo(contrastRatio('#0e1220', '#f5a524'), 10);
  });
  it('rejects malformed colours', () => {
    expect(() => contrastRatio('red', '#fff')).toThrow();
  });
});

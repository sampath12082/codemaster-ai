import { describe, expect, it } from 'vitest';
import { resolveTheme } from './theme';

describe('resolveTheme', () => {
  it('defaults to light', () => {
    expect(resolveTheme(null)).toBe('light');
    expect(resolveTheme('purple')).toBe('light');
  });

  it('keeps a saved dark choice', () => {
    expect(resolveTheme('dark')).toBe('dark');
  });
});

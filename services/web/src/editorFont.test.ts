import { describe, expect, it } from 'vitest';
import { FONT_DEFAULT, FONT_SIZES, loadFontSize, nextFontSize, parseFontSize, saveFontSize } from './editorFont';

describe('editor font size steps', () => {
  it('moves one step smaller or larger', () => {
    expect(nextFontSize(14, 'larger')).toBe(15);
    expect(nextFontSize(14, 'smaller')).toBe(13);
  });

  it('stops at the smallest and largest step', () => {
    expect(nextFontSize(FONT_SIZES[0], 'smaller')).toBe(FONT_SIZES[0]);
    expect(nextFontSize(FONT_SIZES[FONT_SIZES.length - 1], 'larger')).toBe(FONT_SIZES[FONT_SIZES.length - 1]);
  });

  it('reset goes back to the default from any size', () => {
    expect(nextFontSize(20, 'reset')).toBe(FONT_DEFAULT);
    expect(nextFontSize(12, 'reset')).toBe(FONT_DEFAULT);
  });

  it('a size that is not a step starts from the default', () => {
    expect(nextFontSize(17, 'larger')).toBe(15);
    expect(nextFontSize(17, 'smaller')).toBe(13);
  });

  it('uses a stored size only when it is a step', () => {
    expect(parseFontSize('16')).toBe(16);
    expect(parseFontSize('17')).toBe(FONT_DEFAULT);
    expect(parseFontSize('abc')).toBe(FONT_DEFAULT);
    expect(parseFontSize(null)).toBe(FONT_DEFAULT);
  });

  it('saves and loads the size, and falls back when storage is blocked', () => {
    const data: Record<string, string> = {};
    const store = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
    saveFontSize(18, store);
    expect(loadFontSize(store)).toBe(18);
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadFontSize(broken)).toBe(FONT_DEFAULT);
    expect(() => saveFontSize(18, broken)).not.toThrow();
  });
});

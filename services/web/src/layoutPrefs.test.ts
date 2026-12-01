import { describe, expect, it } from 'vitest';
import {
  LAYOUT_KEY,
  SIDEBAR_KEY,
  SPLIT_KEY,
  clampSplit,
  loadLayout,
  loadSidebarOpen,
  loadSplit,
  parseLayout,
  parseSplit,
  saveLayout,
  saveSidebarOpen,
  saveSplit,
  splitAfterKey,
} from './layoutPrefs';

// A Map-backed stand-in for localStorage.
function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('layout choice', () => {
  it('defaults to split, and accepts only stacked as the other choice', () => {
    expect(parseLayout(null)).toBe('split');
    expect(parseLayout('stacked')).toBe('stacked');
    expect(parseLayout('something else')).toBe('split');
  });

  it('is remembered between loads', () => {
    const store = memoryStore();
    saveLayout('stacked', store);
    expect(store.data.get(LAYOUT_KEY)).toBe('stacked');
    expect(loadLayout(store)).toBe('stacked');
  });
});

describe('divider position', () => {
  it('keeps the position between 30 and 70 percent', () => {
    expect(clampSplit(10)).toBe(30);
    expect(clampSplit(95)).toBe(70);
    expect(clampSplit(41.6)).toBe(42);
    expect(clampSplit(Number.NaN)).toBe(50);
  });

  it('reads a saved value, falling back to the middle for missing or bad values', () => {
    expect(parseSplit(null)).toBe(50);
    expect(parseSplit('')).toBe(50);
    expect(parseSplit('abc')).toBe(50);
    expect(parseSplit('62')).toBe(62);
    expect(parseSplit('5')).toBe(30);
  });

  it('is saved clamped', () => {
    const store = memoryStore();
    saveSplit(90, store);
    expect(store.data.get(SPLIT_KEY)).toBe('70');
    expect(loadSplit(store)).toBe(70);
  });

  it('moves with the arrow, page and end keys, and ignores other keys', () => {
    expect(splitAfterKey(50, 'ArrowLeft')).toBe(48);
    expect(splitAfterKey(50, 'ArrowRight')).toBe(52);
    expect(splitAfterKey(50, 'PageUp')).toBe(40);
    expect(splitAfterKey(50, 'PageDown')).toBe(60);
    expect(splitAfterKey(31, 'ArrowLeft')).toBe(30);
    expect(splitAfterKey(69, 'PageDown')).toBe(70);
    expect(splitAfterKey(50, 'Home')).toBe(30);
    expect(splitAfterKey(50, 'End')).toBe(70);
    expect(splitAfterKey(50, 'Enter')).toBeNull();
  });
});

describe('question list', () => {
  it('is open by default and remembers a closed choice', () => {
    const store = memoryStore();
    expect(loadSidebarOpen(store)).toBe(true);
    saveSidebarOpen(false, store);
    expect(store.data.get(SIDEBAR_KEY)).toBe('closed');
    expect(loadSidebarOpen(store)).toBe(false);
  });
});

describe('storage that cannot be reached', () => {
  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };

  it('falls back to the defaults and does not throw', () => {
    expect(loadLayout(broken)).toBe('split');
    expect(loadSplit(broken)).toBe(50);
    expect(loadSidebarOpen(broken)).toBe(true);
    expect(() => saveLayout('stacked', broken)).not.toThrow();
    expect(() => saveSplit(40, broken)).not.toThrow();
    expect(() => saveSidebarOpen(false, broken)).not.toThrow();
  });

  it('uses the defaults when there is no store at all', () => {
    expect(loadLayout(null)).toBe('split');
    expect(loadSidebarOpen(null)).toBe(true);
  });
});

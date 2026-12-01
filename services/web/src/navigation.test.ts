import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_FILTERS } from './filter';
import { clearSession, loadDraft, loadFilters, neighbours, saveDraft, saveFilters } from './navigation';
import type { Question } from './types';

const q = (id: string, technology = 'JAVA') =>
  ({ id, technology, difficulty: 'EASY', title: id, skills: [] }) as unknown as Question;
const all = [q('a'), q('b', 'AWS'), q('c'), q('d')];
const java = { ...EMPTY_FILTERS, technology: 'JAVA' };

describe('neighbours', () => {
  it('walks the whole list and stops at both ends', () => {
    expect(neighbours(all, EMPTY_FILTERS, 'a')).toEqual({ previous: null, next: 'b', position: 1, total: 4, filtered: false });
    expect(neighbours(all, EMPTY_FILTERS, 'd')).toMatchObject({ previous: 'c', next: null, position: 4 });
  });

  it('follows the library filters', () => {
    expect(neighbours(all, java, 'a')).toEqual({ previous: null, next: 'c', position: 1, total: 3, filtered: true });
  });

  it('uses the full list for a question outside the filters', () => {
    expect(neighbours(all, java, 'b')).toEqual({ previous: 'a', next: 'c', position: 2, total: 4, filtered: false });
  });

  it('offers nothing for an unknown question', () => {
    expect(neighbours(all, EMPTY_FILTERS, 'zz')).toMatchObject({ previous: null, next: null, position: 0 });
  });
});

describe('session storage', () => {
  beforeEach(() => {
    // Stored keys are own properties, as in a real Storage object, so Object.keys lists them.
    const storage: Record<string, unknown> = {};
    Object.defineProperties(storage, {
      getItem: { value: (k: string) => (k in storage && typeof storage[k] === 'string' ? storage[k] : null) },
      setItem: { value: (k: string, v: string) => { storage[k] = v; } },
      removeItem: { value: (k: string) => { delete storage[k]; } },
    });
    vi.stubGlobal('sessionStorage', storage);
  });

  it('keeps filters and ignores damaged values', () => {
    saveFilters({ ...EMPTY_FILTERS, technology: 'AWS' });
    expect(loadFilters().technology).toBe('AWS');
    sessionStorage.setItem('codemaster.filters', 'not json');
    expect(loadFilters()).toEqual(EMPTY_FILTERS);
  });

  it('keeps edited code only', () => {
    saveDraft('a', 'mine', 'starter');
    expect(loadDraft('a')).toBe('mine');
    saveDraft('a', 'starter', 'starter');
    expect(loadDraft('a')).toBeNull();
  });

  it('is cleared on sign-out', () => {
    saveDraft('a', 'mine', 'starter');
    saveFilters({ ...EMPTY_FILTERS, technology: 'AWS' });
    clearSession();
    expect(loadDraft('a')).toBeNull();
    expect(loadFilters()).toEqual(EMPTY_FILTERS);
  });
});

import { describe, expect, it } from 'vitest';
import { showsTabBar, TABS, tabForRoute } from './tabs';
import { countActiveFilters, EMPTY_FILTERS } from './filter';

describe('phone tab bar', () => {
  it('has the four places in order, each with a hash link', () => {
    expect(TABS.map((t) => t.label)).toEqual(['Library', 'Tracks', 'Progress', 'Interview']);
    expect(TABS.every((t) => t.href === `#/${t.id}`)).toBe(true);
  });

  it('marks the tab a route belongs to', () => {
    expect(tabForRoute('library')).toBe('library');
    expect(tabForRoute('tracks')).toBe('tracks');
    expect(tabForRoute('track')).toBe('tracks');
    expect(tabForRoute('progress')).toBe('progress');
    expect(tabForRoute('review')).toBe('progress');
    expect(tabForRoute('interview')).toBe('interview');
    expect(tabForRoute('resume')).toBe('interview');
    expect(tabForRoute('problem')).toBeNull();
    expect(tabForRoute('auth')).toBeNull();
  });

  it('is shown when signed in on a browsing page, and not on the practice or sign-in pages', () => {
    expect(showsTabBar('library', true)).toBe(true);
    expect(showsTabBar('library', false)).toBe(false);
    expect(showsTabBar('problem', true)).toBe(false);
    expect(showsTabBar('auth', true)).toBe(false);
    expect(showsTabBar('reset', true)).toBe(false);
  });
});

describe('active filter count', () => {
  it('counts the five choices and leaves the search box out', () => {
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_FILTERS, search: 'spring' })).toBe(0);
    expect(countActiveFilters({ ...EMPTY_FILTERS, technology: 'AWS', difficulty: 'EASY' })).toBe(2);
    expect(countActiveFilters({ technology: 'AWS', difficulty: 'EASY', skill: 'sqs', search: 'x', status: 'todo', format: 'MCQ' })).toBe(5);
  });
});

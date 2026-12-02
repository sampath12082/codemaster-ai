import { describe, expect, it } from 'vitest';
import { bookmarkedIn, loadSaved, MAX_NOTE_LENGTH, noteOf, parseSaved, savedKey, setNote, storeSaved, toggleBookmark } from './saved';

function fakeStore(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return { data, getItem: (k: string) => (k in data ? data[k] : null), setItem: (k: string, v: string) => { data[k] = v; } };
}

describe('bookmarks and notes', () => {
  it('keys the data by learner, in lower case', () => {
    expect(savedKey('Sam@Example.com ')).toBe('codemaster.saved.sam@example.com');
    expect(savedKey(null)).toBe('codemaster.saved.anonymous');
  });

  it('toggles a bookmark without changing the old value', () => {
    const empty = parseSaved(null);
    const one = toggleBookmark(empty, 'java-001');
    expect(one.bookmarks).toEqual(['java-001']);
    expect(empty.bookmarks).toEqual([]);
    expect(toggleBookmark(one, 'java-001').bookmarks).toEqual([]);
    expect(toggleBookmark(one, 'aws-002').bookmarks).toEqual(['java-001', 'aws-002']);
  });

  it('sets, replaces and removes a note; a blank note removes it', () => {
    let s = setNote(parseSaved(null), 'q1', 'remember the lock order', '2026-12-02T10:00:00Z');
    expect(noteOf(s, 'q1')).toBe('remember the lock order');
    expect(s.notes.q1.updatedAt).toBe('2026-12-02T10:00:00Z');
    s = setNote(s, 'q1', 'second version', '2026-12-03T10:00:00Z');
    expect(noteOf(s, 'q1')).toBe('second version');
    s = setNote(s, 'q1', '   ', 'x');
    expect(noteOf(s, 'q1')).toBe('');
    expect(s.notes).toEqual({});
  });

  it('cuts a note that is too long', () => {
    const s = setNote(parseSaved(null), 'q1', 'x'.repeat(MAX_NOTE_LENGTH + 50), 'now');
    expect(noteOf(s, 'q1').length).toBe(MAX_NOTE_LENGTH);
  });

  it('ignores damaged stored values entry by entry', () => {
    expect(parseSaved('nope')).toEqual({ bookmarks: [], notes: {} });
    expect(parseSaved([1, 2])).toEqual({ bookmarks: [], notes: {} });
    const s = parseSaved({ bookmarks: ['a', 3, '', 'a', 'b'], notes: { a: { text: 'hi', updatedAt: 't' }, b: { text: '  ' }, c: 5 } });
    expect(s.bookmarks).toEqual(['a', 'b']);
    expect(Object.keys(s.notes)).toEqual(['a']);
  });

  it('round-trips through a store, per learner, and survives a blocked store', () => {
    const store = fakeStore();
    const value = setNote(toggleBookmark(parseSaved(null), 'q9'), 'q9', 'note', 't');
    storeSaved('a@x.io', value, store);
    expect(loadSaved('a@x.io', store)).toEqual(value);
    expect(loadSaved('b@x.io', store)).toEqual({ bookmarks: [], notes: {} });
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); } };
    expect(loadSaved('a@x.io', blocked).bookmarks).toEqual([]);
    expect(() => storeSaved('a@x.io', value, blocked)).not.toThrow();
    expect(loadSaved('a@x.io', null).bookmarks).toEqual([]);
  });

  it('lists the bookmarked questions that still exist, in list order', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(bookmarkedIn(list, { bookmarks: ['c', 'a', 'gone'], notes: {} }).map((q) => q.id)).toEqual(['a', 'c']);
  });
});

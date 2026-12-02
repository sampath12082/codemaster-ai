import { describe, expect, it } from 'vitest';
import { flagsKey, loadFlaggedOnly, loadFlags, parseFlags, saveFlaggedOnly, saveFlags, toggleFlag } from './flags';

function fakeStore(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => { data[k] = v; },
  };
}

describe('flag storage', () => {
  it('keeps flags per learner, with the learner in the key', () => {
    expect(flagsKey('Sam@Example.com ')).toBe('codemaster.flags.sam@example.com');
    expect(flagsKey(null)).toBe('codemaster.flags.anonymous');
    expect(flagsKey('  ')).toBe('codemaster.flags.anonymous');
  });

  it('saves a sorted list and loads it back for the same learner only', () => {
    const store = fakeStore();
    saveFlags('a@x.io', new Set(['java-002', 'aws-001']), store);
    expect(store.data['codemaster.flags.a@x.io']).toBe('["aws-001","java-002"]');
    expect([...loadFlags('a@x.io', store)].sort()).toEqual(['aws-001', 'java-002']);
    expect(loadFlags('b@x.io', store).size).toBe(0);
  });

  it('ignores stored values that are not a list of question ids', () => {
    expect(parseFlags(null).size).toBe(0);
    expect(parseFlags('not json').size).toBe(0);
    expect(parseFlags('{"a":1}').size).toBe(0);
    expect([...parseFlags('["a", 3, "", null, "b"]')]).toEqual(['a', 'b']);
  });

  it('survives a blocked or full store without throwing', () => {
    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('quota'); },
    };
    expect(loadFlags('a@x.io', blocked).size).toBe(0);
    expect(() => saveFlags('a@x.io', new Set(['q']), blocked)).not.toThrow();
    expect(loadFlags('a@x.io', null).size).toBe(0);
  });

  it('remembers the flagged-only filter, off by default, and survives a blocked store', () => {
    const store = fakeStore();
    expect(loadFlaggedOnly(store)).toBe(false);
    saveFlaggedOnly(true, store);
    expect(store.data['codemaster.flaggedOnly']).toBe('on');
    expect(loadFlaggedOnly(store)).toBe(true);
    saveFlaggedOnly(false, store);
    expect(loadFlaggedOnly(store)).toBe(false);
    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(loadFlaggedOnly(blocked)).toBe(false);
    expect(() => saveFlaggedOnly(true, blocked)).not.toThrow();
  });

  it('toggles one question without changing the set it came from', () => {
    const before = new Set(['a']);
    const on = toggleFlag(before, 'b');
    expect([...on].sort()).toEqual(['a', 'b']);
    expect([...before]).toEqual(['a']);
    expect([...toggleFlag(on, 'a')]).toEqual(['b']);
  });
});

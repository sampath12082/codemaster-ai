import { describe, expect, it } from 'vitest';
import { looksLikeCode } from './optionText';

describe('looksLikeCode: quiz option font', () => {
  it('treats prose with spaces and prose punctuation as body text', () => {
    expect(looksLikeCode('The list is immutable after creation.')).toBe(false);
    expect(looksLikeCode("It's thread-safe, but only for reads")).toBe(false);
    expect(looksLikeCode('Why does the loop stop early?')).toBe(false);
    expect(looksLikeCode('Both A and B')).toBe(false);
  });

  it('treats a single short token with no spaces as code', () => {
    expect(looksLikeCode('int')).toBe(true);
    expect(looksLikeCode('Optional.of')).toBe(true);
    expect(looksLikeCode('ArrayList')).toBe(true);
  });

  it('treats a snippet with symbols as code, even when it has spaces', () => {
    expect(looksLikeCode('x = x + 1')).toBe(true);
    expect(looksLikeCode('list.add(1)')).toBe(true);
    expect(looksLikeCode('for (int i = 0; i < n; i++)')).toBe(true);
    expect(looksLikeCode('a -> a * 2')).toBe(true);
    expect(looksLikeCode('String::valueOf')).toBe(true);
    expect(looksLikeCode('a && b || c')).toBe(true);
  });

  it('treats multi-line text as code', () => {
    expect(looksLikeCode('int a = 1;\nint b = 2;')).toBe(true);
    expect(looksLikeCode('first line\nsecond line')).toBe(true);
  });

  it('ignores surrounding whitespace and treats empty text as prose', () => {
    expect(looksLikeCode('   ')).toBe(false);
    expect(looksLikeCode('  int  ')).toBe(true);
    expect(looksLikeCode('  Several words here  ')).toBe(false);
  });
});

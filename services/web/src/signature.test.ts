import { describe, expect, it } from 'vitest';
import { describeParams, parseJavaSignature, parsePythonSignature, parseSignature, splitTopLevel } from './signature';

describe('parseJavaSignature', () => {
  it('reads the return type, name and parameters', () => {
    expect(parseJavaSignature('public int sumOfDigits(int n)')).toEqual({
      name: 'sumOfDigits',
      returnType: 'int',
      params: [{ name: 'n', type: 'int' }],
    });
  });

  it('skips modifiers and generic declarations before the return type', () => {
    expect(parseJavaSignature('public static <T> List<T> wrap(T value)')).toEqual({
      name: 'wrap',
      returnType: 'List<T>',
      params: [{ name: 'value', type: 'T' }],
    });
  });

  it('keeps commas inside generic parameter types together', () => {
    expect(parseJavaSignature('public int total(Map<String, Integer> counts, String label)')?.params).toEqual([
      { name: 'counts', type: 'Map<String, Integer>' },
      { name: 'label', type: 'String' },
    ]);
  });

  it('reads array and varargs types', () => {
    expect(parseJavaSignature('int first(int[] values, String... rest)')?.params).toEqual([
      { name: 'values', type: 'int[]' },
      { name: 'rest', type: 'String...' },
    ]);
    expect(parseJavaSignature('int first(int values[])')?.params).toEqual([{ name: 'values', type: 'int[]' }]);
  });

  it('drops annotations and final from parameters', () => {
    expect(parseJavaSignature('void log(@NonNull final String message)')?.params).toEqual([
      { name: 'message', type: 'String' },
    ]);
  });

  it('has no parameters for an empty list, and ignores a throws clause', () => {
    expect(parseJavaSignature('public void reset() throws IOException')).toEqual({
      name: 'reset',
      returnType: 'void',
      params: [],
    });
  });

  it('returns null for text it cannot read', () => {
    expect(parseJavaSignature('sum(int n)')).toBeNull();
    expect(parseJavaSignature('no brackets here')).toBeNull();
  });
});

describe('parsePythonSignature', () => {
  it('reads typed parameters and the return annotation', () => {
    expect(parsePythonSignature('def count_words(text: str) -> dict[str, int]')).toEqual({
      name: 'count_words',
      returnType: 'dict[str, int]',
      params: [{ name: 'text', type: 'str' }],
    });
  });

  it('reads untyped parameters, defaults and a missing return annotation', () => {
    expect(parsePythonSignature('def pick(items, limit: int = 3)')).toEqual({
      name: 'pick',
      returnType: null,
      params: [
        { name: 'items', type: null },
        { name: 'limit', type: 'int' },
      ],
    });
  });

  it('returns null when the line is not a def', () => {
    expect(parsePythonSignature('class Thing')).toBeNull();
  });
});

describe('parseSignature', () => {
  it('reads Python for the Python technology and Java otherwise', () => {
    expect(parseSignature('def f(a: int) -> int', 'PYTHON')?.returnType).toBe('int');
    expect(parseSignature('public int f(int a)', 'JAVA')?.returnType).toBe('int');
  });

  it('gives null without a signature', () => {
    expect(parseSignature(null, 'JAVA')).toBeNull();
  });
});

describe('splitTopLevel', () => {
  it('does not split inside brackets or quotes', () => {
    expect(splitTopLevel('a = [1, 2], b = "x, y"')).toEqual(['a = [1, 2]', 'b = "x, y"']);
  });
});

describe('describeParams', () => {
  it('shows none for no parameters and leaves out a missing type', () => {
    expect(describeParams([])).toBe('none');
    expect(describeParams([{ name: 'a', type: null }, { name: 'b', type: 'int' }])).toBe('a, b (int)');
  });
});

import { describe, expect, it } from 'vitest';
import { createPyState, formatPython, indentColumn, pyNewLineIndent, pyScan } from './python';

const lines = (...l: string[]) => l.join('\n');

describe('formatPython', () => {
  it('maps two-space blocks onto four-space levels and keeps nesting', () => {
    const src = lines('def f(x):', '  y = 1', '  if y:', '    return 2', '  return 3');
    expect(formatPython(src)).toBe(lines('def f(x):', '    y = 1', '    if y:', '        return 2', '    return 3'));
  });

  it('keeps the same block structure: every line keeps its depth relative to the others', () => {
    const src = lines('if a:', '      x = 1', '      if b:', '            y = 2', 'z = 3');
    const out = formatPython(src).split('\n');
    expect(out).toEqual(['if a:', '    x = 1', '    if b:', '        y = 2', 'z = 3']);
  });

  it('turns tab indentation into four-space levels (tabs count to multiples of eight)', () => {
    expect(formatPython(lines('if a:', '\tx = 1', '\tif b:', '\t\ty = 2'))).toBe(
      lines('if a:', '    x = 1', '    if b:', '        y = 2'),
    );
  });

  it('refuses a dedent to a column that matches no open block, leaving the code as it was', () => {
    expect(() => formatPython(lines('if a:', '        x = 1', '    y = 2'))).toThrow(/does not match/);
  });

  it('leaves the content of triple-quoted strings alone', () => {
    const src = lines('def f():', '    s = """', '  keep me', '"""', '    return s');
    expect(formatPython(src)).toBe(lines('def f():', '    s = """', '  keep me', '"""', '    return s'));
  });

  it('shifts continuation lines inside brackets with the line that opened them', () => {
    const src = lines('def f():', '      x = foo(', '          1,', '          2)', '      return x');
    expect(formatPython(src)).toBe(lines('def f():', '    x = foo(', '        1,', '        2)', '    return x'));
  });

  it('treats a backslash-continued line as part of the statement above it', () => {
    const src = lines('x = 1 + \\', '  2', 'y = 3');
    expect(formatPython(src)).toBe(lines('x = 1 + \\', '  2', 'y = 3'));
  });

  it('gives comment lines the level of the block they sit in and keeps blank lines empty', () => {
    const src = lines('def f():', '  # note', '', '  return 1');
    expect(formatPython(src)).toBe(lines('def f():', '    # note', '', '    return 1'));
  });

  it('does not treat a # inside a string as a comment', () => {
    const src = lines('x = "#not a comment"', 'if x:', '  y = "a\'b"');
    expect(formatPython(src)).toBe(lines('x = "#not a comment"', 'if x:', '    y = "a\'b"'));
  });

  it('is idempotent', () => {
    const src = lines('class A:', '   def f(self):', '     if x:', '         return [', '  1, 2]');
    const once = formatPython(src);
    expect(formatPython(once)).toBe(once);
  });
});

describe('pyScan', () => {
  it('tracks an open triple-quoted string across lines', () => {
    const st = createPyState();
    pyScan('x = """abc', st, 0);
    expect(st.quote).toBe('"""');
    pyScan('still inside """', st, 0);
    expect(st.quote).toBeNull();
  });

  it('counts brackets and remembers the indentation of the line that opened them', () => {
    const st = createPyState();
    pyScan('x = f(a, [', st, 4);
    expect(st.openers).toEqual([4, 4]);
    pyScan('])', st, 4);
    expect(st.openers).toEqual([]);
  });

  it('reads indentation with tabs as Python does', () => {
    expect(indentColumn('\tx')).toBe(8);
    expect(indentColumn('  \tx')).toBe(8);
    expect(indentColumn('   x')).toBe(3);
  });
});

describe('pyNewLineIndent', () => {
  const fresh = () => createPyState();

  it('indents one level after a colon', () => {
    expect(pyNewLineIndent(fresh(), 'def f(x):')).toBe(4);
    expect(pyNewLineIndent(fresh(), '    if x:')).toBe(8);
  });

  it('keeps the current indentation on an ordinary line', () => {
    expect(pyNewLineIndent(fresh(), '    y = 1')).toBe(4);
  });

  it('ignores a colon that is only in a comment', () => {
    expect(pyNewLineIndent(fresh(), '    y = 1  # note:')).toBe(4);
  });

  it('dedents one level after return, pass, break, continue and raise', () => {
    expect(pyNewLineIndent(fresh(), '        return 1')).toBe(4);
    expect(pyNewLineIndent(fresh(), '    raise ValueError()')).toBe(0);
  });

  it('indents inside an open bracket from the line that opened it', () => {
    expect(pyNewLineIndent(fresh(), '    x = [')).toBe(8);
  });

  it('returns null inside a string so no indentation is inserted', () => {
    expect(pyNewLineIndent(fresh(), 'doc = """')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { enterEdit, formatDocument, languageFor, pasteEdit } from './index';

const at = (doc: string, marker = '|') => {
  const i = doc.indexOf(marker);
  return { doc: doc.replace(marker, ''), pos: i };
};

describe('languageFor', () => {
  it('uses Python only for the Python technology', () => {
    expect(languageFor('PYTHON')).toBe('python');
    expect(languageFor('JAVA')).toBe('java');
    expect(languageFor('SPRING_BOOT')).toBe('java');
  });
});

describe('enterEdit (Java)', () => {
  const enter = (src: string) => {
    const { doc, pos } = at(src);
    const r = enterEdit('java', doc, pos, pos);
    return { doc: r.doc, caret: r.caret };
  };

  it('indents one level after an opening brace', () => {
    expect(enter('void f() {|')).toEqual({ doc: 'void f() {\n    ', caret: 'void f() {\n    '.length });
  });

  it('keeps the statement level on an ordinary line inside a block', () => {
    expect(enter('class A {\n        int a = 1;|').doc).toBe('class A {\n        int a = 1;\n    ');
  });

  it('splits an empty brace pair onto three lines with the caret indented in the middle', () => {
    const { doc, pos } = at('class A {|}');
    const r = enterEdit('java', doc, pos, pos);
    expect(r.doc).toBe('class A {\n    \n}');
    expect(r.caret).toBe('class A {\n    '.length);
  });

  it('does not add indentation inside a text block', () => {
    const { doc, pos } = at('String t = """|');
    expect(enterEdit('java', doc, pos, pos).doc).toBe('String t = """\n');
  });

  it('moves the rest of the line after the caret to the new line, without its old spaces', () => {
    const { doc, pos } = at('void f() {|    return;');
    expect(enterEdit('java', doc, pos, pos).doc).toBe('void f() {\n    return;');
  });
});

describe('enterEdit (Python)', () => {
  it('indents after a colon and keeps the level on ordinary lines', () => {
    expect(enterEdit('python', 'def f(x):', 9, 9).doc).toBe('def f(x):\n    ');
    expect(enterEdit('python', '    y = 1', 9, 9).doc).toBe('    y = 1\n    ');
  });

  it('splits brackets and indents the middle line', () => {
    const doc = 'x = [|]';
    const pos = doc.indexOf('|');
    const plain = doc.replace('|', '');
    expect(enterEdit('python', plain, pos, pos).doc).toBe('x = [\n    \n]');
  });
});

describe('pasteEdit', () => {
  it('re-indents pasted Java lines for the position they land in', () => {
    const doc = 'class A {\n    void f() {\n        \n    }\n}';
    const at = doc.indexOf('        \n') + 8;
    const pasted = 'int a = 1;\nif (a > 0) {\nreturn a;\n}';
    const r = pasteEdit('java', doc, at, at, pasted);
    expect(r.doc).toBe(
      'class A {\n    void f() {\n        int a = 1;\n        if (a > 0) {\n            return a;\n        }\n    }\n}',
    );
  });

  it('places the caret after the pasted text', () => {
    const doc = 'class A {\n    \n}';
    const at = doc.indexOf('    \n') + 4;
    const r = pasteEdit('java', doc, at, at, 'int a;\nint b;');
    expect(r.doc.slice(0, r.caret)).toBe('class A {\n    int a;\n    int b;');
  });

  it('keeps a single-line paste exactly as it is', () => {
    expect(pasteEdit('java', 'a', 1, 1, 'bc').doc).toBe('abc');
  });

  it('re-indents pasted Python relative to the line it lands on, keeping its own shape', () => {
    const doc = 'def f():\n    \n';
    const at = doc.indexOf('    \n') + 4;
    const pasted = 'if x:\n    y = 1\nreturn y';
    expect(pasteEdit('python', doc, at, at, pasted).doc).toBe('def f():\n    if x:\n        y = 1\n    return y\n');
  });

  it('does not change lines inside a pasted triple-quoted string', () => {
    const doc = 'def f():\n    \n';
    const at = doc.indexOf('    \n') + 4;
    const pasted = 's = """\n  keep\n"""';
    expect(pasteEdit('python', doc, at, at, pasted).doc).toBe('def f():\n    s = """\n  keep\n"""\n');
  });
});

describe('formatDocument', () => {
  it('formats Java and keeps the caret on the same code', () => {
    const doc = 'class A {\nint x;|\n}';
    const caret = doc.indexOf('|');
    const r = formatDocument('java', doc.replace('|', ''), caret);
    expect(r).toEqual({ ok: true, doc: 'class A {\n    int x;\n}', caret: 'class A {\n    int x;'.length });
  });

  it('formats Python to four-space levels', () => {
    const r = formatDocument('python', 'def f():\n  return 1', 0);
    expect(r).toEqual({ ok: true, doc: 'def f():\n    return 1', caret: 0 });
  });

  it('reports an error and returns nothing when Python blocks cannot be kept', () => {
    const r = formatDocument('python', 'if a:\n        x\n    y', 0);
    expect(r.ok).toBe(false);
  });
});

describe('SQL editing', () => {
  it('is chosen for SQL Server and keeps the line indentation', () => {
    expect(languageFor('SQL_SERVER')).toBe('sql');
    expect(enterEdit('sql', '  SELECT 1', 10, 10).doc).toBe('  SELECT 1\n  ');
  });

  it('never rewrites pasted or formatted SQL', () => {
    expect(pasteEdit('sql', '', 0, 0, 'SELECT {\n  1').doc).toBe('SELECT {\n  1');
    expect(formatDocument('sql', 'select 1\n      from t', 0)).toEqual({ ok: true, doc: 'select 1\n      from t', caret: 0 });
  });
});

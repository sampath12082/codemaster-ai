import { describe, expect, it } from 'vitest';
import { indentLines, insertIndent, newline } from './editorIndent';

describe('newline', () => {
  it('keeps the current indentation', () => {
    const v = '  int x = 1;';
    const r = newline(v, v.length, v.length);
    expect(r.value).toBe('  int x = 1;\n  ');
    expect(r.start).toBe(v.length + 3);
  });

  it('adds one level after an opening brace', () => {
    const v = 'void f() {';
    const r = newline(v, v.length, v.length);
    expect(r.value).toBe('void f() {\n    ');
  });

  it('splits an empty bracket pair onto three lines', () => {
    const r = newline('{}', 1, 1);
    expect(r.value).toBe('{\n    \n}');
    expect(r.start).toBe(6);
  });

  it('keeps nested indent after a brace on an indented line', () => {
    const v = '    if (ok) {';
    expect(newline(v, v.length, v.length).value).toBe('    if (ok) {\n        ');
  });

  it('adds no spaces at the start of an unindented line', () => {
    expect(newline('\nfoo', 0, 0).value).toBe('\n\nfoo');
  });
});

describe('insertIndent', () => {
  it('inserts four spaces at the caret', () => {
    const r = insertIndent('ab', 1, 1);
    expect(r.value).toBe('a    b');
    expect(r.start).toBe(5);
  });
});

describe('indentLines', () => {
  it('indents every selected line', () => {
    const r = indentLines('a\nb', 0, 3, false);
    expect(r.value).toBe('    a\n    b');
    expect(r.start).toBe(4);
    expect(r.end).toBe(11);
  });

  it('outdents each line by up to four spaces', () => {
    const r = indentLines('    a\n  b', 0, 9, true);
    expect(r.value).toBe('a\nb');
    expect(r.start).toBe(0);
    expect(r.end).toBe(3);
  });

  it('leaves unindented lines alone when outdenting', () => {
    expect(indentLines('a\nb', 0, 3, true).value).toBe('a\nb');
  });
});

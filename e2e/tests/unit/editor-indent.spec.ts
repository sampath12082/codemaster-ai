import { test, expect } from '@playwright/test';
// The indent logic lives in the static client; these tests import it directly, no browser needed.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { newline, indentLines, insertIndent } = require('../../../services/core-api/src/main/resources/static/editor-indent.js');

test.describe('editor auto-indent (pure logic)', () => {
  test('Enter keeps the current line indentation', () => {
    const value = '  int x = 1;';
    const r = newline(value, value.length, value.length);
    expect(r.value).toBe('  int x = 1;\n  ');
    expect(r.start).toBe(value.length + 3);
  });

  test('Enter after an opening brace adds one indent level', () => {
    const value = 'void f() {';
    const r = newline(value, value.length, value.length);
    expect(r.value).toBe('void f() {\n    ');
    expect(r.start).toBe(value.length + 5);
  });

  test('Enter between brackets splits them onto three lines with the caret indented', () => {
    const r = newline('{}', 1, 1);
    expect(r.value).toBe('{\n    \n}');
    expect(r.start).toBe(6);
    expect(r.end).toBe(6);
  });

  test('Enter inside an indented block keeps the nested indent after a brace', () => {
    const value = '    if (ok) {';
    const r = newline(value, value.length, value.length);
    expect(r.value).toBe('    if (ok) {\n        ');
  });

  test('Enter at the start of a line with no indent adds no spaces', () => {
    const r = newline('\nfoo', 0, 0);
    expect(r.value).toBe('\n\nfoo');
  });

  test('Tab with no selection inserts four spaces at the caret', () => {
    const r = insertIndent('ab', 1, 1);
    expect(r.value).toBe('a    b');
    expect(r.start).toBe(5);
  });

  test('indenting a selection indents every selected line', () => {
    const r = indentLines('a\nb', 0, 3, false);
    expect(r.value).toBe('    a\n    b');
    expect(r.start).toBe(4);
    expect(r.end).toBe(11);
  });

  test('Shift+Tab outdents each line by up to four spaces', () => {
    const r = indentLines('    a\n  b', 0, 9, true);
    expect(r.value).toBe('a\nb');
    expect(r.start).toBe(0);
    expect(r.end).toBe(3);
  });

  test('Shift+Tab on an unindented line changes nothing', () => {
    const r = indentLines('a\nb', 0, 3, true);
    expect(r.value).toBe('a\nb');
  });
});

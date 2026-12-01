import { describe, expect, it } from 'vitest';
import { formatJava } from './java';

const lines = (...l: string[]) => l.join('\n');

describe('formatJava', () => {
  it('indents a class, its methods and their bodies in four-space steps', () => {
    const src = lines('public class A {', 'int x;', 'void f() {', 'return;', '}', '}');
    expect(formatJava(src)).toBe(lines('public class A {', '    int x;', '    void f() {', '        return;', '    }', '}'));
  });

  it('re-indents code that was typed with the wrong indentation, including extra spaces and tabs', () => {
    const src = lines('class A {', '      void f() {', '\t\t\tint a = 1;', '   }', '}');
    expect(formatJava(src)).toBe(lines('class A {', '    void f() {', '        int a = 1;', '    }', '}'));
  });

  it('ignores braces and parentheses inside string and char literals and comments', () => {
    const src = lines(
      'void f() {',
      'String s = "{ not a block (";',
      "char c = '}';",
      '// a comment with {',
      '/* block { ( */',
      'int y = 1;',
      '}',
    );
    expect(formatJava(src)).toBe(lines(
      'void f() {',
      '    String s = "{ not a block (";',
      "    char c = '}';",
      '    // a comment with {',
      '    /* block { ( */',
      '    int y = 1;',
      '}',
    ));
  });

  it('handles escaped quotes inside strings', () => {
    const src = lines('void f() {', 'String s = "a \\" } b";', 'int z;', '}');
    expect(formatJava(src)).toBe(lines('void f() {', '    String s = "a \\" } b";', '    int z;', '}'));
  });

  it('leaves text block content untouched, because its whitespace is part of the string', () => {
    const src = lines('void f() {', 'String t = """', '  {', '      keep', '  """;', 'int z;', '}');
    expect(formatJava(src)).toBe(lines('void f() {', '    String t = """', '  {', '      keep', '  """;', '    int z;', '}'));
  });

  it('indents case labels one level inside a switch and their statements one more', () => {
    const src = lines('switch (x) {', 'case 1:', 'foo();', 'break;', 'default:', 'bar();', '}');
    expect(formatJava(src)).toBe(lines(
      'switch (x) {',
      '    case 1:',
      '        foo();',
      '        break;',
      '    default:',
      '        bar();',
      '}',
    ));
  });

  it('indents arrow-form switch cases and their block bodies', () => {
    const src = lines('switch (x) {', 'case 1 -> foo();', 'case 2 -> {', 'bar();', '}', 'default -> baz();', '}');
    expect(formatJava(src)).toBe(lines(
      'switch (x) {',
      '    case 1 -> foo();',
      '    case 2 -> {',
      '        bar();',
      '    }',
      '    default -> baz();',
      '}',
    ));
  });

  it('indents a chained stream whose lambda has a block body', () => {
    const src = lines(
      'List<String> r = items.stream()',
      '.filter(x -> x.length() > 2)',
      '.map(x -> {',
      'return x;',
      '})',
      '.toList();',
    );
    expect(formatJava(src)).toBe(lines(
      'List<String> r = items.stream()',
      '    .filter(x -> x.length() > 2)',
      '    .map(x -> {',
      '        return x;',
      '    })',
      '    .toList();',
    ));
  });

  it('indents a lambda block passed as an argument relative to the line it starts on', () => {
    const src = lines('list.forEach(x -> {', 'print(x);', '});', 'done();');
    expect(formatJava(src)).toBe(lines('list.forEach(x -> {', '    print(x);', '});', 'done();'));
  });

  it('indents continuation lines of a multi-line argument list', () => {
    const src = lines('foo(a,', 'b,', 'c);');
    expect(formatJava(src)).toBe(lines('foo(a,', '    b,', '    c);'));
  });

  it('indents the body of an if without braces, then returns to the statement level', () => {
    const src = lines('void f() {', 'if (x)', 'y();', 'z();', '}');
    expect(formatJava(src)).toBe(lines('void f() {', '    if (x)', '        y();', '    z();', '}'));
  });

  it('keeps annotations on their own line and indents the declaration under them', () => {
    const src = lines('class A {', '@Override', 'public String toString() {', 'return "x";', '}', '}');
    expect(formatJava(src)).toBe(lines(
      'class A {',
      '    @Override',
      '    public String toString() {',
      '        return "x";',
      '    }',
      '}',
    ));
  });

  it('accepts an opening brace on its own line (Allman style)', () => {
    const src = lines('void f()', '{', 'int x;', '}');
    expect(formatJava(src)).toBe(lines('void f()', '{', '    int x;', '}'));
  });

  it('indents array initializers one element per line', () => {
    const src = lines('int[] a = {', '1,', '2', '};');
    expect(formatJava(src)).toBe(lines('int[] a = {', '    1,', '    2', '};'));
  });

  it('indents a block comment and aligns its star lines under the opening', () => {
    const src = lines('class A {', '/**', '* doc', '*/', 'int x;', '}');
    expect(formatJava(src)).toBe(lines('class A {', '    /**', '     * doc', '     */', '    int x;', '}'));
  });

  it('keeps blank lines empty and never changes the number of lines', () => {
    const src = lines('class A {', '   ', '', 'int x;', '}');
    const out = formatJava(src);
    expect(out).toBe(lines('class A {', '', '', '    int x;', '}'));
    expect(out.split('\n')).toHaveLength(src.split('\n').length);
  });

  it('is idempotent', () => {
    const src = lines(
      'public class A {',
      'static int f(int n) {',
      'switch (n) {',
      'case 1 -> { return 2; }',
      'default:',
      'return items.stream()',
      '.map(x -> { return x; })',
      '.count();',
      '}',
      '}',
      '}',
    );
    const once = formatJava(src);
    expect(formatJava(once)).toBe(once);
  });

  it('only ever changes leading whitespace', () => {
    const src = lines('class A{', 'void f(){ int a=1;  }', '}');
    const out = formatJava(src).split('\n');
    const srcLines = src.split('\n');
    out.forEach((line, i) => expect(line.trimStart()).toBe(srcLines[i].trimStart()));
  });
});

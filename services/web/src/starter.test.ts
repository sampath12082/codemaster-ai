import { describe, expect, it } from 'vitest';
import { signatureStarter, springPackage, springStarter, starterFor } from './starter';

describe('starterFor', () => {
  it('gives a doc comment and a method body for an item with a signature', () => {
    expect(starterFor({ signature: 'public int sum(int n)', constraints: [] })).toBe(
      '/**\n * Returns: int\n * Parameters: n (int)\n */\npublic int sum(int n) {\n    // your solution here\n}',
    );
    expect(signatureStarter('int x()')).toBe(
      '/**\n * Returns: int\n * Parameters: none\n */\nint x() {\n    // your solution here\n}',
    );
  });

  it('lists every parameter with its type, and keeps generic and array types whole', () => {
    expect(
      signatureStarter('public static Map<String, Integer> count(List<String> words, int[] limits)'),
    ).toBe(
      '/**\n * Returns: Map<String, Integer>\n * Parameters: words (List<String>), limits (int[])\n */\n' +
        'public static Map<String, Integer> count(List<String> words, int[] limits) {\n    // your solution here\n}',
    );
  });

  it('gives the stub alone when the signature cannot be read', () => {
    expect(signatureStarter('sum(int n)')).toBe('sum(int n) {\n    // your solution here\n}');
  });

  it('gives a full Java file with the package from the constraints for a Spring item', () => {
    const text = starterFor({
      signature: null,
      constraints: ['Use the existing package com.codemaster.catalog.', 'Do not change the application class.'],
    });

    expect(text.startsWith('package com.codemaster.catalog;\n')).toBe(true);
    expect(text).not.toContain('null');
  });

  it('never shows the word null in a Spring starter', () => {
    expect(starterFor({ signature: null, constraints: [] })).not.toContain('null');
  });
});

describe('springPackage', () => {
  it('reads the package name without the trailing full stop', () => {
    expect(springPackage(['Use the package com.codemaster.security.'])).toBe('com.codemaster.security');
  });

  it('falls back to com.codemaster when no constraint names a package', () => {
    expect(springPackage(['Do not change the application class.'])).toBe('com.codemaster');
    expect(springPackage([])).toBe('com.codemaster');
  });

  it('is the first package a constraint names', () => {
    expect(springPackage(['Use com.codemaster.catalog.', 'Use com.codemaster.security.'])).toBe('com.codemaster.catalog');
  });
});

describe('springStarter', () => {
  it('starts with a package line and a comment, and nothing else', () => {
    expect(springStarter(['Use com.codemaster.catalog.'])).toBe(
      'package com.codemaster.catalog;\n\n' +
        '// Write the whole Java file here, with every class you need.\n' +
        '// Keep the package line: Spring Boot scans com.codemaster.\n',
    );
  });
});

describe('SQL starter', () => {
  it('is a comment, not a Java file', () => {
    expect(starterFor({ signature: null, constraints: [], technology: 'SQL_SERVER' })).toBe(
      '-- Write your T-SQL query here.\n',
    );
  });
});

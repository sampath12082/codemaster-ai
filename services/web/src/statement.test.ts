import { describe, expect, it } from 'vitest';
import { examplesTable, inlineParts, parseExampleInput, statementBlocks } from './statement';
import type { Example } from './types';

describe('statementBlocks', () => {
  it('keeps plain text as a paragraph', () => {
    expect(statementBlocks('Return the sum of the digits of n.')).toEqual([
      { kind: 'paragraph', text: 'Return the sum of the digits of n.' },
    ]);
  });

  it('joins wrapped lines into one paragraph and splits on blank lines', () => {
    expect(statementBlocks('First line\ncontinues here.\n\nSecond.')).toEqual([
      { kind: 'paragraph', text: 'First line continues here.' },
      { kind: 'paragraph', text: 'Second.' },
    ]);
  });

  it('turns dash, star and dot lines into a list of rules', () => {
    const blocks = statementBlocks('Build the endpoint.\n- When id is 1, return 200.\n- Otherwise return 404.\nUse Spring 3.');
    expect(blocks).toEqual([
      { kind: 'paragraph', text: 'Build the endpoint.' },
      { kind: 'list', items: ['When id is 1, return 200.', 'Otherwise return 404.'] },
      { kind: 'paragraph', text: 'Use Spring 3.' },
    ]);
    expect(statementBlocks('* one\n• two')).toEqual([{ kind: 'list', items: ['one', 'two'] }]);
  });

  it('returns nothing for an empty statement', () => {
    expect(statementBlocks('  \n\n')).toEqual([]);
  });
});

describe('parseExampleInput', () => {
  it('reads name and value pairs', () => {
    expect(parseExampleInput('n = 1234')).toEqual([{ key: 'n', value: '1234' }]);
    expect(parseExampleInput('s = "a, b", k = 3')).toEqual([
      { key: 's', value: '"a, b"' },
      { key: 'k', value: '3' },
    ]);
  });

  it('gives null for an input with no names', () => {
    expect(parseExampleInput('[1, 2, 3]')).toBeNull();
    expect(parseExampleInput('')).toBeNull();
  });
});

const ex = (input: string, output: string, explanation?: string): Example => ({ input, output, explanation: explanation ?? null });

describe('examplesTable', () => {
  it('makes a table with a column per input name and an output column', () => {
    expect(examplesTable([ex('n = 1234', '10'), ex('n = 0', '0')])).toEqual({
      columns: ['n', 'Output'],
      rows: [['1234', '10'], ['0', '0']],
    });
  });

  it('adds an explanation column only when an example has one', () => {
    expect(examplesTable([ex('n = 1234', '10', '1 + 2 + 3 + 4 = 10'), ex('n = 0', '0')])?.columns).toEqual([
      'n',
      'Output',
      'Explanation',
    ]);
  });

  it('gives null when the inputs do not share the same names', () => {
    expect(examplesTable([ex('n = 1', '1'), ex('m = 1', '1')])).toBeNull();
    expect(examplesTable([ex('a = 1, b = 2', '3'), ex('a = 1', '1')])).toBeNull();
  });

  it('gives null when an input cannot be read, so the examples stay as text', () => {
    expect(examplesTable([ex('[1, 2]', '2')])).toBeNull();
    expect(examplesTable([])).toBeNull();
  });

  it('keeps every value as written in the example', () => {
    expect(examplesTable([ex('f = x -> x + 3, x = 1', '4')])?.rows).toEqual([['x -> x + 3', '1', '4']]);
  });
});

describe('inlineParts', () => {
  it('marks text between backticks as code and keeps the rest', () => {
    expect(inlineParts('Return `n % 10` now')).toEqual([
      { code: false, text: 'Return ' },
      { code: true, text: 'n % 10' },
      { code: false, text: ' now' },
    ]);
  });

  it('leaves text with angle brackets as text, not HTML', () => {
    expect(inlineParts('<script>x</script>')).toEqual([{ code: false, text: '<script>x</script>' }]);
  });
});

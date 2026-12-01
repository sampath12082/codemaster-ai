import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { diagnosticsField, setDiagnostics } from './diagnostics';

function underlines(text: string, diagnostics: { line: number; column: number; message: string }[]) {
  let state = EditorState.create({ doc: text, extensions: [diagnosticsField] });
  state = state.update({ effects: setDiagnostics.of(diagnostics) }).state;
  const ranges: { from: number; to: number; text: string }[] = [];
  state.field(diagnosticsField).between(0, state.doc.length, (from, to) => {
    ranges.push({ from, to, text: state.doc.sliceString(from, to) });
  });
  return ranges;
}

describe('compile error underlines', () => {
  it('underlines the word at the reported column, on the reported line', () => {
    const ranges = underlines('int x = 1;\nint y = total + 1;', [{ line: 2, column: 9, message: 'cannot find symbol' }]);

    // Line 2 starts at offset 11; "total" starts at column 9 of that line, which is offset 19.
    expect(ranges).toEqual([{ from: 19, to: 24, text: 'total' }]);
  });

  it('underlines one character when the column is not on a word', () => {
    const ranges = underlines('return 1', [{ line: 1, column: 8, message: "';' expected" }]);

    expect(ranges.map((r) => r.text)).toEqual(['1']);
  });

  it('ignores lines outside the document instead of failing', () => {
    expect(underlines('x', [{ line: 9, column: 1, message: 'end of file' }])).toEqual([]);
  });

  it('clears when given an empty list', () => {
    expect(underlines('x = 1', [])).toEqual([]);
  });
});

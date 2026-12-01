import { RangeSetBuilder, StateEffect, StateField, type Text } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view';

/** A compile error position, as the server reports it: line and column count from 1 in the learner's code. */
export interface EditorDiagnostic {
  line: number;
  column: number;
  message: string;
}

/** Replaces the underlined errors. An empty list clears them. */
export const setDiagnostics = StateEffect.define<EditorDiagnostic[]>();

const underline = Decoration.mark({ class: 'cm-compile-error' });

/**
 * Builds the underline ranges. The column points at the first character of the error. The underline covers the
 * word there, or one character when the column is not on a word. Lines and columns outside the document are skipped.
 */
export function rangesFor(doc: Text, diagnostics: EditorDiagnostic[]): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const sorted = [...diagnostics].sort((a, b) => a.line - b.line || a.column - b.column);
  for (const d of sorted) {
    if (d.line < 1 || d.line > doc.lines) continue;
    const line = doc.line(d.line);
    const text = line.text;
    let start = d.column > 0 ? Math.min(d.column - 1, text.length) : 0;
    let end = start;
    while (end < text.length && /[\w$]/.test(text[end])) end++;
    if (end === start) end = Math.min(start + 1, text.length);
    if (end === start && text.length === 0) continue;
    if (end > start) builder.add(line.from + start, line.from + end, underline);
  }
  return builder.finish();
}

export const diagnosticsField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setDiagnostics)) return rangesFor(tr.state.doc, effect.value);
    }
    return tr.docChanged ? decorations.map(tr.changes) : decorations;
  },
  provide: (field) => EditorView.decorations.from(field),
});

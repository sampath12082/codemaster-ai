// Editor extras that are not language rules: indent guides, and error underlines with a hover message.

import { RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  hoverTooltip,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';

/** A problem in the code. Line and column are 1-based, as compilers print them. */
export interface EditorDiagnostic {
  line: number;
  column: number;
  message: string;
}

interface Span {
  from: number;
  to: number;
  message: string;
}

export const setDiagnostics = StateEffect.define<EditorDiagnostic[]>();

function spanOf(doc: EditorView['state']['doc'], d: EditorDiagnostic): Span | null {
  if (!Number.isFinite(d.line) || d.line < 1) return null;
  const line = doc.line(Math.min(d.line, doc.lines));
  const offset = Math.max(0, Math.min(d.column - 1, line.length));
  const from = line.from + offset;
  // Underline the word at the column; on a blank position, the next character so the mark is visible.
  const word = /^[\w$]+/.exec(doc.sliceString(from, line.to));
  const to = word ? from + word[0].length : Math.min(line.to, from + 1);
  return { from, to: Math.max(to, from), message: d.message };
}

const diagnosticsField = StateField.define<Span[]>({
  create: () => [],
  update(spans, tr) {
    let next = spans.map((s) => ({ ...s, from: tr.changes.mapPos(s.from), to: tr.changes.mapPos(s.to) }));
    for (const e of tr.effects) {
      if (e.is(setDiagnostics)) {
        next = e.value.map((d) => spanOf(tr.state.doc, d)).filter((s): s is Span => s !== null);
      }
    }
    return next;
  },
  provide: (f) =>
    EditorView.decorations.from(f, (spans) =>
      Decoration.set(
        spans.filter((s) => s.to > s.from).map((s) => Decoration.mark({ class: 'cm-diagnostic-error' }).range(s.from, s.to)),
        true,
      ),
    ),
});

const diagnosticHover = hoverTooltip((view, pos) => {
  const span = view.state.field(diagnosticsField).find((s) => pos >= s.from && pos <= s.to);
  if (!span) return null;
  return {
    pos: span.from,
    end: span.to,
    above: true,
    create() {
      const dom = document.createElement('div');
      dom.className = 'cm-diagnostic-tooltip';
      dom.setAttribute('role', 'tooltip');
      dom.textContent = span.message;
      return { dom };
    },
  };
});

/** Guide lines at each four-column indent level of a line's leading spaces. Drawn as a line background. */
function guideDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  let last = -1;
  for (const { from, to } of view.visibleRanges) {
    const first = doc.lineAt(from).number;
    const end = doc.lineAt(to).number;
    for (let n = first; n <= end; n++) {
      if (n <= last) continue;
      last = n;
      const line = doc.line(n);
      const spaces = /^ */.exec(line.text)![0].length;
      const levels = Math.floor(spaces / 4);
      if (levels > 0 && line.text.trim() !== '') {
        builder.add(
          line.from,
          line.from,
          Decoration.line({ class: 'cm-indent-guides', attributes: { style: `background-size: ${levels * 4}ch 100%` } }),
        );
      }
    }
  }
  return builder.finish();
}

const indentGuides = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = guideDecorations(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged) this.decorations = guideDecorations(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);

export function diagnosticsExtensions(): Extension[] {
  return [diagnosticsField, diagnosticHover];
}

export function indentGuideExtensions(): Extension[] {
  return [indentGuides];
}

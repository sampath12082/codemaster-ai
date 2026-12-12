// Language-aware editing rules shared by the editor: Enter, paste and whole-document formatting.
// Each rule takes the document text and returns the complete new text and caret, so it can be tested
// without a browser. The editor turns the difference into a single change.

import { createJavaState, formatJava, javaLine, javaNewLineIndent, setIndent } from './java';
import { createPyState, formatPython, indentColumn, pyNewLineIndent, pyScan } from './python';

export type Language = 'java' | 'python' | 'sql';

/** Python for the Python technology, SQL for SQL Server; Java for Java and Spring Boot. */
export function languageFor(technology: string): Language {
  if (technology === 'PYTHON') return 'python';
  return technology === 'SQL_SERVER' ? 'sql' : 'java';
}

export interface Edited {
  doc: string;
  caret: number;
}

export type FormatResult = { ok: true; doc: string; caret: number } | { ok: false; error: string };

const lineStartOf = (doc: string, pos: number) => doc.lastIndexOf('\n', pos - 1) + 1;
const lineEndOf = (doc: string, pos: number) => {
  const i = doc.indexOf('\n', pos);
  return i < 0 ? doc.length : i;
};
const leadingWs = (line: string) => /^[ \t]*/.exec(line)?.[0].length ?? 0;

/** Offset in the new text of a position given as (line, column) in the old text, keeping it on the same code. */
function remapCaret(oldLines: string[], newLines: string[], line: number, col: number): number {
  let off = 0;
  for (let i = 0; i < line; i++) off += newLines[i].length + 1;
  const oldLead = leadingWs(oldLines[line]);
  const newLead = leadingWs(newLines[line]);
  const c = col <= oldLead ? newLead : newLead + (col - oldLead);
  return off + Math.min(c, newLines[line].length);
}

/** Enter: a new line with the indentation the language expects. Between a bracket pair it splits the pair. */
export function enterEdit(lang: Language, doc: string, from: number, to: number): Edited {
  const ls = lineStartOf(doc, from);
  const le = lineEndOf(doc, to);
  const prior = doc.slice(0, ls).split('\n');
  prior.pop(); // the newline that ends the previous line
  const prefix = doc.slice(ls, from);
  const after = doc.slice(to, le);
  const afterTrim = after.replace(/^[ \t]+/, '');
  const head = doc.slice(0, from);
  const tail = doc.slice(le);

  // SQL has no block syntax to follow: the new line keeps the indentation of the line it came from.
  if (lang === 'sql') {
    const breakText = '\n' + ' '.repeat(indentColumn(prefix));
    return { doc: head + breakText + afterTrim + tail, caret: head.length + breakText.length };
  }

  let ind: number | null;
  let st: ReturnType<typeof createJavaState> | ReturnType<typeof createPyState>;
  if (lang === 'java') {
    const js = createJavaState();
    for (const l of prior) javaLine(js, l);
    st = js;
    ind = javaNewLineIndent(js, prefix, afterTrim);
  } else {
    const ps = createPyState();
    for (const l of prior) pyScan(l, ps, indentColumn(l));
    st = ps;
    ind = pyNewLineIndent(ps, prefix);
  }

  const pairs: Record<string, string> = { '{': '}', '(': ')', '[': ']' };
  const opener = prefix.slice(-1);
  if (ind !== null && pairs[opener] && afterTrim[0] === pairs[opener]) {
    const inner = lang === 'java' ? javaNewLineIndent(st as ReturnType<typeof createJavaState>, prefix, '') : ind;
    const outer = lang === 'java' ? javaNewLineIndent(st as ReturnType<typeof createJavaState>, prefix, afterTrim) : indentColumn(prefix);
    const innerN = inner ?? ind;
    const outerN = outer ?? 0;
    const mid = '\n' + ' '.repeat(innerN) + '\n' + ' '.repeat(outerN) + afterTrim;
    return { doc: head + mid + tail, caret: head.length + 1 + innerN };
  }

  const restOfLine = ind === null ? after : afterTrim; // inside a string, the text after the caret is content
  const breakText = ind === null ? '\n' : '\n' + ' '.repeat(ind);
  return { doc: head + breakText + restOfLine + tail, caret: head.length + breakText.length };
}

/**
 * Paste: the pasted text is inserted as typed, then every line after the first one is re-indented for its
 * position. Lines inside strings or text blocks keep their whitespace, since it is part of the value.
 */
export function pasteEdit(lang: Language, doc: string, from: number, to: number, pasted: string): Edited {
  const raw = doc.slice(0, from) + pasted + doc.slice(to);
  const caretPos = from + pasted.length;
  const pastedLines = pasted.split('\n');
  // SQL is pasted as it is.
  if (pastedLines.length === 1 || lang === 'sql') return { doc: raw, caret: caretPos };

  const L = doc.slice(0, from).split('\n').length - 1;
  const M = L + pastedLines.length - 1;
  const oldLines = raw.split('\n');
  const lines = [...oldLines];
  const caretLineCol = caretPos - lineStartOf(raw, caretPos);

  if (lang === 'java') {
    const st = createJavaState();
    for (let i = 0; i <= L; i++) javaLine(st, lines[i]);
    for (let i = L + 1; i <= M; i++) {
      const ind = javaLine(st, lines[i]);
      if (ind !== null) lines[i] = setIndent(lines[i], ind);
    }
  } else {
    const st = createPyState();
    for (let i = 0; i < L; i++) pyScan(lines[i], st, indentColumn(lines[i]));
    const prefixLine = lines[L].slice(0, from - lineStartOf(raw, from));
    const firstReal = pastedLines.findIndex((p) => p.trim() !== '');
    if (firstReal >= 0) {
      const anchor =
        firstReal === 0
          ? indentColumn(lines[L])
          : pyNewLineIndent(st, prefixLine) ?? indentColumn(prefixLine);
      const refCol = indentColumn(pastedLines[firstReal]);
      pyScan(lines[L], st, indentColumn(lines[L]));
      let ownerDelta = 0;
      for (let i = L + 1; i <= M; i++) {
        const line = lines[i];
        if (st.quote) {
          pyScan(line, st, indentColumn(line));
          continue;
        }
        if (line.trim() === '') {
          lines[i] = '';
          continue;
        }
        const col = indentColumn(line);
        let spaces: number;
        if (st.openers.length > 0 || st.cont) {
          spaces = Math.max(0, col + ownerDelta);
        } else {
          spaces = Math.max(0, anchor + col - refCol);
          ownerDelta = spaces - col;
        }
        lines[i] = ' '.repeat(spaces) + line.trimStart();
        pyScan(line, st, col);
      }
    }
  }

  const caret = remapCaret(oldLines, lines, M, caretLineCol);
  return { doc: lines.join('\n'), caret };
}

/** Format code: re-indents the whole document. The caret stays on the same code. */
export function formatDocument(lang: Language, doc: string, caret: number): FormatResult {
  if (lang === 'sql') return { ok: true, doc, caret };
  let formatted: string;
  try {
    formatted = lang === 'java' ? formatJava(doc) : formatPython(doc);
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
  if (formatted === doc) return { ok: true, doc, caret };
  const line = doc.slice(0, caret).split('\n').length - 1;
  const col = caret - lineStartOf(doc, caret);
  return {
    ok: true,
    doc: formatted,
    caret: remapCaret(doc.split('\n'), formatted.split('\n'), line, col),
  };
}

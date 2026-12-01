// Python indentation. Python blocks are defined by indentation, so formatting maps every distinct indentation
// column of the original code onto a level of four spaces, in order. Equal columns stay equal and deeper columns
// stay deeper, so the block structure is kept exactly. A dedent to a column that matches no open block is an
// error, and the document is left alone.

export const INDENT = 4;

export interface PyState {
  quote: string | null; // open triple-quoted (or single-quoted) string carried to the next line
  openers: number[]; // physical indentation of the line that opened each unclosed bracket
  cont: boolean; // the previous line ended with a backslash
}

export function createPyState(): PyState {
  return { quote: null, openers: [], cont: false };
}

export function clonePyState(st: PyState): PyState {
  return { quote: st.quote, openers: [...st.openers], cont: st.cont };
}

/** Column of the first non-blank character; tabs advance to the next multiple of eight, as Python counts them. */
export function indentColumn(line: string): number {
  let col = 0;
  for (const ch of line) {
    if (ch === ' ') col++;
    else if (ch === '\t') col = (Math.floor(col / 8) + 1) * 8;
    else break;
  }
  return col;
}

/** Advances the scanner over one physical line. `col` is the line's indentation, recorded for new brackets. */
export function pyScan(line: string, st: PyState, col: number): void {
  let i = 0;
  const n = line.length;
  while (i < n) {
    if (st.quote) {
      const q = st.quote;
      let closed = false;
      while (i < n) {
        if (line[i] === '\\') i += 2;
        else if (line.startsWith(q, i)) {
          i += q.length;
          closed = true;
          break;
        } else i++;
      }
      if (closed) st.quote = null;
      continue;
    }
    const c = line[i];
    if (c === '#') break;
    if (c === '"' || c === "'") {
      const triple = line.startsWith(c.repeat(3), i);
      st.quote = triple ? c.repeat(3) : c;
      i += st.quote.length;
      continue;
    }
    if (c === '(' || c === '[' || c === '{') st.openers.push(col);
    else if ((c === ')' || c === ']' || c === '}') && st.openers.length) st.openers.pop();
    i++;
  }
  // An unclosed single-quoted string is a syntax error; do not let it swallow the following lines.
  if (st.quote && st.quote.length === 1) st.quote = null;
  st.cont = st.quote === null && /\\$/.test(line);
}

const DEDENT_WORDS = new Set(['return', 'pass', 'break', 'continue', 'raise']);

/**
 * The indentation Enter gives the line after `prefix` (the caret line's text before the caret). `st` is the
 * scanner state before the caret line. Returns null inside a string, where no indentation may be inserted.
 */
export function pyNewLineIndent(st: PyState, prefix: string): number | null {
  const s = clonePyState(st);
  pyScan(prefix, s, indentColumn(prefix));
  if (s.quote) return null;
  if (s.openers.length) return s.openers[s.openers.length - 1] + INDENT;
  const col = indentColumn(prefix);
  const code = prefix.replace(/#.*$/, '').trimEnd();
  if (code.endsWith(':')) return col + INDENT;
  const word = code.trim().split(/[\s(:]/)[0];
  if (DEDENT_WORDS.has(word) && col >= INDENT) return col - INDENT;
  return col;
}

function reindentLine(line: string, spaces: number): string {
  return line.trim() === '' ? '' : ' '.repeat(spaces) + line.trimStart();
}

/** Re-indents a whole Python document by mapping its indentation columns onto levels of four spaces. */
export function formatPython(text: string): string {
  const lines = text.split('\n');
  const st = createPyState();
  const cols = [0];
  const levels = [0];
  let ownerDelta = 0;
  // Comment-only lines take the indentation of the next code line, so a comment above a block's first line goes with it.
  const out: (string | null)[] = lines.map((line, lineNo) => {
    if (st.quote) {
      pyScan(line, st, indentColumn(line));
      return line; // string content: must not change
    }
    if (line.trim() === '') return '';
    const col = indentColumn(line);
    if (st.openers.length > 0 || st.cont) {
      pyScan(line, st, col);
      return reindentLine(line, Math.max(0, col + ownerDelta));
    }
    if (line.trim().startsWith('#')) {
      pyScan(line, st, col);
      return null;
    }
    let popped = false;
    while (cols.length > 1 && col < cols[cols.length - 1]) {
      cols.pop();
      levels.pop();
      popped = true;
    }
    if (col > cols[cols.length - 1]) {
      if (popped) throw new Error(`Line ${lineNo + 1}: indentation does not match any outer block`);
      cols.push(col);
      levels.push(levels[levels.length - 1] + 1);
    }
    const spaces = levels[levels.length - 1] * INDENT;
    ownerDelta = spaces - col;
    pyScan(line, st, col);
    return reindentLine(line, spaces);
  });

  for (let i = 0; i < out.length; i++) {
    if (out[i] !== null) continue;
    let j = i + 1;
    while (j < out.length && (out[j] === null || out[j] === '')) j++;
    const target = j < out.length ? indentColumn(out[j] as string) : 0;
    out[i] = reindentLine(lines[i], target);
  }
  return out.join('\n');
}

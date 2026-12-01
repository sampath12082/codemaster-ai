// Auto-indent rules for the solution editor. Pure functions: they take the text and the selection
// and return the new text and selection, so they can be unit tested without a DOM.

export const INDENT = '    ';
const OPEN = '{([';
const CLOSE = '})]';

export interface EditResult {
  value: string;
  start: number;
  end: number;
}

// True only for one real character that is in the set. indexOf('') is 0, so empty strings must be excluded.
function inSet(set: string, ch: string): boolean {
  return ch.length === 1 && set.indexOf(ch) >= 0;
}

function lineStart(value: string, pos: number): number {
  return pos > 0 ? value.lastIndexOf('\n', pos - 1) + 1 : 0;
}

function leadingWhitespace(value: string, pos: number): string {
  const match = /^[ \t]*/.exec(value.slice(lineStart(value, pos)));
  return match ? match[0] : '';
}

// Enter: keep indentation, add a level after an opening bracket, split an empty bracket pair.
export function newline(value: string, start: number, end: number): EditResult {
  const indent = leadingWhitespace(value, start);
  const before = value.slice(0, start);
  const after = value.slice(end);
  const prev = before.slice(-1);
  const next = after.slice(0, 1);
  const inner = inSet(OPEN, prev) ? indent + INDENT : indent;

  if (inSet(OPEN, prev) && inSet(CLOSE, next)) {
    const caret = before.length + 1 + inner.length;
    return { value: before + '\n' + inner + '\n' + indent + after, start: caret, end: caret };
  }
  const text = '\n' + inner;
  const pos = before.length + text.length;
  return { value: before + text + after, start: pos, end: pos };
}

// Tab with no selection: insert one indent step at the caret.
export function insertIndent(value: string, start: number, end: number): EditResult {
  const pos = start + INDENT.length;
  return { value: value.slice(0, start) + INDENT + value.slice(end), start: pos, end: pos };
}

// Tab with a selection indents each selected line; Shift+Tab removes up to four leading spaces from each.
export function indentLines(value: string, start: number, end: number, shift: boolean): EditResult {
  const from = lineStart(value, start);
  let to = value.indexOf('\n', end);
  if (to < 0) to = value.length;

  let firstDelta = 0;
  let totalDelta = 0;
  const out = value
    .slice(from, to)
    .split('\n')
    .map((line, i) => {
      if (shift) {
        const match = /^ {1,4}/.exec(line);
        const removed = match ? match[0].length : 0;
        if (i === 0) firstDelta = -removed;
        totalDelta -= removed;
        return line.slice(removed);
      }
      if (i === 0) firstDelta = INDENT.length;
      totalDelta += INDENT.length;
      return INDENT + line;
    });

  const newStart = Math.max(from, start + firstDelta);
  const newEnd = Math.max(newStart, end + totalDelta);
  return {
    value: value.slice(0, from) + out.join('\n') + value.slice(to),
    start: newStart,
    end: newEnd,
  };
}

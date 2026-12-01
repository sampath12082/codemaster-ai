// Java indentation. A line-by-line state machine over a small lexer: it knows strings, char literals,
// text blocks, comments, braces, parentheses and switch labels, so braces inside literals are ignored.
// Only leading whitespace is ever changed, so formatting cannot change what the code means.

export const INDENT = 4;

type Kind = 'block' | 'switch' | 'paren';

interface Ctx {
  kind: Kind;
  base: number; // indentation of the line that opened this context
  inCase: boolean; // switch only: inside a colon-style case body
  switchHeader: boolean; // paren only: this is the '(' of a switch header
  savedBase: number; // statement base of the enclosing statement, restored when this block closes
}

export interface JavaState {
  stack: Ctx[];
  stmtBase: number; // indentation of the first line of the statement being written
  ended: boolean; // the previous code ended a statement, so the next line starts one
  inBlockComment: boolean;
  inTextBlock: boolean;
  commentIndent: number; // indentation of the line that opened the current block comment
}

export function createJavaState(): JavaState {
  return { stack: [], stmtBase: 0, ended: true, inBlockComment: false, inTextBlock: false, commentIndent: 0 };
}

export function cloneJavaState(st: JavaState): JavaState {
  return { ...st, stack: st.stack.map((c) => ({ ...c })) };
}

type TokT = 'word' | 'open' | 'close' | 'semi' | 'colon' | 'arrow' | 'at' | 'op' | 'str' | 'comment';
interface Tok {
  t: TokT;
  v: string;
}

function findTextBlockEnd(text: string, from: number): number {
  for (let j = from; j < text.length; ) {
    if (text[j] === '\\') j += 2;
    else if (text.startsWith('"""', j)) return j;
    else j++;
  }
  return -1;
}

// Splits one line into tokens. Literal and comment contents are not tokenised, so braces inside them are invisible.
function lex(text: string, bc0: boolean, tb0: boolean): { toks: Tok[]; bc: boolean; tb: boolean } {
  const toks: Tok[] = [];
  let bc = bc0;
  let tb = tb0;
  const n = text.length;
  let i = 0;
  while (i < n) {
    if (tb) {
      const j = findTextBlockEnd(text, i);
      if (j < 0) break;
      tb = false;
      i = j + 3;
      toks.push({ t: 'str', v: '"""' });
      continue;
    }
    if (bc) {
      const j = text.indexOf('*/', i);
      if (j < 0) break;
      bc = false;
      i = j + 2;
      toks.push({ t: 'comment', v: '' });
      continue;
    }
    const c = text[i];
    if (c === ' ' || c === '\t' || c === '\r') {
      i++;
    } else if (text.startsWith('//', i)) {
      toks.push({ t: 'comment', v: '' });
      break;
    } else if (text.startsWith('/*', i)) {
      bc = true;
      i += 2;
      toks.push({ t: 'comment', v: '' });
    } else if (text.startsWith('"""', i)) {
      tb = true;
      i += 3;
      toks.push({ t: 'str', v: '"""' });
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && text[j] !== c) j += text[j] === '\\' ? 2 : 1;
      i = Math.min(j + 1, n);
      toks.push({ t: 'str', v: c });
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < n && /[\w$]/.test(text[j])) j++;
      toks.push({ t: 'word', v: text.slice(i, j) });
      i = j;
    } else if (/[0-9]/.test(c)) {
      let j = i + 1;
      while (j < n && /[\w.]/.test(text[j])) j++;
      toks.push({ t: 'word', v: text.slice(i, j) });
      i = j;
    } else if (c === '(' || c === '[' || c === '{') {
      toks.push({ t: 'open', v: c });
      i++;
    } else if (c === ')' || c === ']' || c === '}') {
      toks.push({ t: 'close', v: c });
      i++;
    } else if (c === ';') {
      toks.push({ t: 'semi', v: c });
      i++;
    } else if (text.startsWith('->', i)) {
      toks.push({ t: 'arrow', v: '->' });
      i += 2;
    } else if (text.startsWith('::', i)) {
      toks.push({ t: 'op', v: '::' });
      i += 2;
    } else if (c === ':') {
      toks.push({ t: 'colon', v: c });
      i++;
    } else if (c === '@') {
      toks.push({ t: 'at', v: c });
      i++;
    } else {
      toks.push({ t: 'op', v: c });
      i++;
    }
  }
  return { toks, bc, tb };
}

// "@Name" or "@Name(...)" with nothing else on the line. Such a line does not continue into the next one.
function isAnnotationOnly(sig: Tok[]): boolean {
  if (sig[0].t !== 'at' || sig[1]?.t !== 'word') return false;
  let i = 2;
  while (sig[i]?.v === '.' && sig[i].t === 'op' && sig[i + 1]?.t === 'word') i += 2;
  if (i === sig.length) return true;
  if (sig[i].t !== 'open' || sig[i].v !== '(') return false;
  let depth = 0;
  for (let j = i; j < sig.length; j++) {
    if (sig[j].t === 'open' && sig[j].v === '(') depth++;
    else if (sig[j].t === 'close' && sig[j].v === ')') depth--;
    if (depth === 0) return j === sig.length - 1;
  }
  return false;
}

const isCaseLabel = (t: Tok) => t.t === 'word' && (t.v === 'case' || t.v === 'default');

/**
 * Indentation for one line, then the state is advanced past it. Returns the number of spaces the line should
 * have, or null when the line is inside a text block (its whitespace is string content and must not change).
 * A blank line returns ''.
 */
export function javaLine(st: JavaState, text: string): number | null {
  const startsInText = st.inTextBlock;
  const startsInComment = st.inBlockComment;
  const { toks, bc, tb } = lex(text, startsInComment, startsInText);
  const sig = toks.filter((t) => t.t !== 'comment');
  const first = sig[0];
  const top = st.stack[st.stack.length - 1];
  const inner = top
    ? top.kind === 'switch'
      ? top.base + INDENT + (top.inCase ? INDENT : 0)
      : top.base + INDENT
    : 0;
  const continuation = !st.ended;

  let ind: number | null;
  if (startsInText) {
    ind = null;
  } else if (startsInComment) {
    ind = text.trimStart().startsWith('*') ? st.commentIndent + 1 : null;
  } else if (!first) {
    ind = text.trim() === '' ? 0 : top?.kind === 'paren' ? top.base + INDENT : inner;
  } else if (top?.kind === 'paren') {
    ind = first.t === 'close' ? top.base : top.base + INDENT;
  } else if (top?.kind === 'switch' && isCaseLabel(first)) {
    ind = top.base + INDENT;
  } else if (first.t === 'close') {
    ind = top ? top.base : 0;
  } else if (continuation) {
    ind = first.t === 'open' && first.v === '{' ? st.stmtBase : st.stmtBase + INDENT;
  } else {
    ind = inner;
  }

  if (ind !== null && !startsInComment && first && !continuation) st.stmtBase = ind;

  // Advance the stack past this line's tokens.
  const lineInd = ind ?? st.stmtBase;
  let lastSwitchParen = false;
  let prev: Tok | undefined;
  for (const tk of sig) {
    const wasSwitchParen = lastSwitchParen;
    lastSwitchParen = false;
    if (tk.t === 'open' && tk.v === '(') {
      st.stack.push({ kind: 'paren', base: lineInd, inCase: false, switchHeader: prev?.t === 'word' && prev.v === 'switch', savedBase: st.stmtBase });
    } else if (tk.t === 'open' && tk.v === '[') {
      st.stack.push({ kind: 'paren', base: lineInd, inCase: false, switchHeader: false, savedBase: st.stmtBase });
    } else if (tk.t === 'open' && tk.v === '{') {
      const cur = st.stack[st.stack.length - 1];
      const kind: Kind = wasSwitchParen ? 'switch' : 'block';
      // A brace inside an argument list (lambda or anonymous class) hangs from the line it sits on.
      const base = cur?.kind === 'paren' ? lineInd : continuation ? st.stmtBase : lineInd;
      st.stack.push({ kind, base, inCase: false, switchHeader: false, savedBase: st.stmtBase });
    } else if (tk.t === 'close' && (tk.v === ')' || tk.v === ']')) {
      const cur = st.stack[st.stack.length - 1];
      if (cur?.kind === 'paren') {
        st.stack.pop();
        lastSwitchParen = tk.v === ')' && cur.switchHeader;
      }
    } else if (tk.t === 'close' && tk.v === '}') {
      while (st.stack.length && st.stack[st.stack.length - 1].kind === 'paren') st.stack.pop();
      const closed = st.stack.pop();
      if (closed) st.stmtBase = closed.savedBase;
    }
    prev = tk;
  }

  const after = st.stack[st.stack.length - 1];
  if (ind !== null && first && top?.kind === 'switch' && isCaseLabel(first) && !startsInComment) {
    top.inCase = sig[sig.length - 1].t === 'colon';
  }

  if (sig.length > 0 && !startsInComment) {
    const last = sig[sig.length - 1];
    if (after?.kind === 'paren') st.ended = false;
    else if (isAnnotationOnly(sig)) st.ended = true;
    else if (last.t === 'semi' || (last.t === 'open' && last.v === '{') || (last.t === 'close' && last.v === '}')) st.ended = true;
    else if (last.t === 'colon' && isCaseLabel(first)) st.ended = true;
    else if (last.t === 'op' && last.v === ',' && after?.kind === 'block') st.ended = true;
    else st.ended = false;
  }

  if (bc && !startsInComment) st.commentIndent = lineInd;
  st.inBlockComment = bc;
  st.inTextBlock = tb;
  return ind;
}

// Replaces only the leading whitespace of a line.
export function setIndent(line: string, spaces: number): string {
  return ' '.repeat(spaces) + line.trimStart();
}

/** Re-indents a whole Java document. Lines inside text blocks are returned unchanged. */
export function formatJava(text: string): string {
  const st = createJavaState();
  return text
    .split('\n')
    .map((line) => {
      const ind = javaLine(st, line);
      return ind === null ? line : setIndent(line, ind);
    })
    .join('\n');
}

/**
 * The indentation a new line gets when Enter is pressed after `prefix` (the caret line's text before the caret),
 * with `after` being the text that follows the caret on the same line. `st` is the state before the caret line.
 * Returns null inside a text block, where no indentation may be inserted.
 */
export function javaNewLineIndent(st: JavaState, prefix: string, after: string): number | null {
  const s = cloneJavaState(st);
  javaLine(s, prefix);
  if (s.inTextBlock) return null;
  if (s.inBlockComment) return s.commentIndent + 1;
  // A blank "after" would be treated as an empty line; a placeholder word gives the statement rule instead.
  const probe = after.trim() === '' ? 'x' : after;
  return javaLine(cloneJavaState(s), probe);
}

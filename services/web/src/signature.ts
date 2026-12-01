// Reads a method signature from a question's `signature` field: its name, return type and parameters.
// Used for the function section of the statement and for the doc comment in the starter code.
// Anything this cannot read returns null, and the callers then show no derived text.

export interface Param {
  name: string;
  type: string | null; // null when the signature gives no type (Python without annotations)
}

export interface FunctionShape {
  name: string;
  returnType: string | null; // null when the signature gives no return type
  params: Param[];
}

const JAVA_MODIFIERS = new Set([
  'public', 'private', 'protected', 'static', 'final', 'synchronized', 'abstract', 'native', 'strictfp', 'default',
]);

/**
 * Splits text at commas that are outside brackets, angle brackets and string literals.
 * Empty parts are dropped. Used for parameter lists and for the values in example inputs.
 */
export function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';
  for (const ch of text) {
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if ('([{<'.includes(ch)) {
      depth += 1;
    } else if (')]}>'.includes(ch)) {
      depth = Math.max(0, depth - 1);
    } else if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts.filter((p) => p !== '');
}

// Index of the '>' that closes the '<' at the start of the text, or -1.
function closingAngle(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '<') depth += 1;
    else if (text[i] === '>') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseJavaParam(text: string): Param | null {
  const cleaned = text
    .replace(/@[\w.]+(\([^)]*\))?/g, '')
    .replace(/\bfinal\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // A name may be followed by array brackets, as in `int values[]`; those belong to the type.
  const match = /^(.*\S)\s+([A-Za-z_$][\w$]*)((?:\[\])*)$/.exec(cleaned);
  if (!match) return null;
  return { name: match[2], type: (match[1] + match[3]).trim() };
}

/** Reads a Java method header such as `public static int sum(int[] values)`. */
export function parseJavaSignature(signature: string): FunctionShape | null {
  const open = signature.indexOf('(');
  const close = signature.lastIndexOf(')');
  if (open < 0 || close < open) return null;

  let head = signature.slice(0, open).trim();
  for (;;) {
    head = head.trimStart();
    if (head.startsWith('<')) {
      const end = closingAngle(head);
      if (end < 0) return null;
      head = head.slice(end + 1);
      continue;
    }
    const word = /^[a-z]+\b/.exec(head);
    if (word && JAVA_MODIFIERS.has(word[0])) {
      head = head.slice(word[0].length);
      continue;
    }
    break;
  }

  const named = /^(.*\S)\s+([A-Za-z_$][\w$]*)$/.exec(head);
  if (!named) return null;

  const params: Param[] = [];
  for (const part of splitTopLevel(signature.slice(open + 1, close))) {
    const param = parseJavaParam(part);
    if (!param) return null;
    params.push(param);
  }
  return { name: named[2], returnType: named[1].trim(), params };
}

/** Reads a Python def line such as `def count(text: str, limit: int = 3) -> int`. */
export function parsePythonSignature(signature: string): FunctionShape | null {
  const match = /^def\s+([A-Za-z_]\w*)\s*\(([\s\S]*)\)\s*(?:->\s*(.+?))?\s*$/.exec(signature.trim());
  if (!match) return null;

  const params: Param[] = [];
  for (const part of splitTopLevel(match[2])) {
    const declaration = part.split('=')[0].trim();
    const colon = declaration.indexOf(':');
    const name = (colon < 0 ? declaration : declaration.slice(0, colon)).trim().replace(/^\*+/, '');
    if (!/^[A-Za-z_]\w*$/.test(name)) return null;
    const type = colon < 0 ? null : declaration.slice(colon + 1).trim();
    params.push({ name, type: type || null });
  }
  const returnType = match[3] ? match[3].replace(/:\s*$/, '').trim() : null;
  return { name: match[1], returnType: returnType || null, params };
}

/** Reads the signature in the language of its item. Python signatures start with `def`, the rest are Java. */
export function parseSignature(signature: string | null, technology: string): FunctionShape | null {
  if (!signature) return null;
  return technology === 'PYTHON' ? parsePythonSignature(signature) : parseJavaSignature(signature);
}

/** The parameters as shown to a learner: `n (int)`, or `text` when no type is given. */
export function describeParams(params: Param[]): string {
  if (params.length === 0) return 'none';
  return params.map((p) => (p.type ? `${p.name} (${p.type})` : p.name)).join(', ');
}

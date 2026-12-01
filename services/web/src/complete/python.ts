// Python completion, computed in the browser from the editor text alone. Like the Java source, it is a
// text-level approximation: types come from literals and annotations in the editor, and methods come from
// the small tables below. It does not run or analyse the code.

import { snippetCompletion, type Completion, type CompletionResult } from '@codemirror/autocomplete';

export const PY_KEYWORDS = [
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
  'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
];

export const PY_BUILTINS = [
  'abs', 'all', 'any', 'bool', 'chr', 'dict', 'divmod', 'enumerate', 'filter', 'float', 'format', 'int', 'isinstance',
  'iter', 'len', 'list', 'map', 'max', 'min', 'next', 'open', 'ord', 'pow', 'print', 'range', 'repr', 'reversed',
  'round', 'set', 'sorted', 'str', 'sum', 'tuple', 'type', 'zip',
];

export const PY_SNIPPETS: Completion[] = [
  snippetCompletion('def ${name}(${args}):\n    ${}', { label: 'def', type: 'keyword', detail: 'function' }),
  snippetCompletion('for ${item} in ${iterable}:\n    ${}', { label: 'for', type: 'keyword', detail: 'for loop' }),
  snippetCompletion('if ${condition}:\n    ${}', { label: 'if', type: 'keyword', detail: 'if block' }),
];

const METHOD = (name: string, sig: string, returns: string): Completion => ({
  label: name,
  type: 'method',
  detail: returns,
  info: `${sig} -> ${returns}`,
  apply: `${name}(`,
});

const STR_METHODS: Completion[] = [
  METHOD('lower', 'lower()', 'str'),
  METHOD('upper', 'upper()', 'str'),
  METHOD('strip', 'strip(chars=None)', 'str'),
  METHOD('split', 'split(sep=None)', 'list[str]'),
  METHOD('join', 'join(iterable)', 'str'),
  METHOD('replace', 'replace(old, new)', 'str'),
  METHOD('startswith', 'startswith(prefix)', 'bool'),
  METHOD('endswith', 'endswith(suffix)', 'bool'),
  METHOD('find', 'find(sub)', 'int'),
  METHOD('count', 'count(sub)', 'int'),
  METHOD('format', 'format(*args)', 'str'),
  METHOD('isdigit', 'isdigit()', 'bool'),
  METHOD('isalpha', 'isalpha()', 'bool'),
];

const LIST_METHODS: Completion[] = [
  METHOD('append', 'append(x)', 'None'),
  METHOD('extend', 'extend(iterable)', 'None'),
  METHOD('insert', 'insert(i, x)', 'None'),
  METHOD('remove', 'remove(x)', 'None'),
  METHOD('pop', 'pop(i=-1)', 'item'),
  METHOD('index', 'index(x)', 'int'),
  METHOD('count', 'count(x)', 'int'),
  METHOD('sort', 'sort(key=None, reverse=False)', 'None'),
  METHOD('reverse', 'reverse()', 'None'),
  METHOD('clear', 'clear()', 'None'),
  METHOD('copy', 'copy()', 'list'),
];

const DICT_METHODS: Completion[] = [
  METHOD('get', 'get(key, default=None)', 'value'),
  METHOD('items', 'items()', 'view'),
  METHOD('keys', 'keys()', 'view'),
  METHOD('values', 'values()', 'view'),
  METHOD('pop', 'pop(key, default)', 'value'),
  METHOD('setdefault', 'setdefault(key, default=None)', 'value'),
  METHOD('update', 'update(other)', 'None'),
  METHOD('clear', 'clear()', 'None'),
  METHOD('copy', 'copy()', 'dict'),
];

const SET_METHODS: Completion[] = [
  METHOD('add', 'add(x)', 'None'),
  METHOD('discard', 'discard(x)', 'None'),
  METHOD('remove', 'remove(x)', 'None'),
  METHOD('union', 'union(*others)', 'set'),
  METHOD('intersection', 'intersection(*others)', 'set'),
  METHOD('difference', 'difference(*others)', 'set'),
  METHOD('clear', 'clear()', 'None'),
];

const METHODS_BY_TYPE: Record<string, Completion[]> = {
  str: STR_METHODS,
  list: LIST_METHODS,
  dict: DICT_METHODS,
  set: SET_METHODS,
};

/** The container or string type a Python annotation or literal names, or null when unknown. */
export function pyTypeFromAnnotation(annotation: string): string | null {
  const base = /^\s*([A-Za-z_]\w*)/.exec(annotation)?.[1];
  if (!base) return null;
  const lower = base.toLowerCase();
  if (lower === 'str') return 'str';
  if (lower === 'list') return 'list';
  if (lower === 'dict') return 'dict';
  if (lower === 'set') return 'set';
  return null;
}

// Assignments "name = value" or "name: type = value" at the start of a line.
const ASSIGNMENT = /^[ \t]*([A-Za-z_]\w*)[ \t]*(?::[ \t]*([^=\n]+?))?[ \t]*=(?!=)[ \t]*([^\n]*)$/gm;
// Function parameters "name: type" inside a def line.
const PARAMETER = /([A-Za-z_]\w*)[ \t]*:[ \t]*([A-Za-z_][\w\[\], .]*)/g;

function typeOfValue(value: string): string | null {
  const v = value.trim();
  if (/^(["']|[rbfuRBFU]{1,2}["'])/.test(v)) return 'str';
  if (/^\[/.test(v) || /^list\(/.test(v)) return 'list';
  if (/^\{[^}]*:/.test(v) || /^dict\(/.test(v) || /^\{\s*\}$/.test(v)) return 'dict';
  if (/^set\(/.test(v)) return 'set';
  return null;
}

/** name -> container or string type, from annotations and literal assignments in the text. */
export function pyVariableTypes(text: string): Map<string, string> {
  const types = new Map<string, string>();
  for (const match of text.matchAll(PARAMETER)) {
    const t = pyTypeFromAnnotation(match[2]);
    if (t && !types.has(match[1])) types.set(match[1], t);
  }
  for (const match of text.matchAll(ASSIGNMENT)) {
    const name = match[1];
    const t = (match[2] ? pyTypeFromAnnotation(match[2]) : null) ?? typeOfValue(match[3]);
    if (t && !types.has(name)) types.set(name, t);
  }
  return types;
}

// Names bound in the text: assignments, parameters, def and class names, for-loop targets.
const NAME_BINDINGS = [
  /^[ \t]*([A-Za-z_]\w*)[ \t]*(?::[^=\n]*)?=(?!=)/gm,
  /\bdef[ \t]+([A-Za-z_]\w*)/g,
  /\bclass[ \t]+([A-Za-z_]\w*)/g,
  /\bfor[ \t]+([A-Za-z_]\w*)[ \t]+in\b/g,
];

function boundNames(text: string): string[] {
  const names = new Set<string>();
  for (const re of NAME_BINDINGS) for (const match of text.matchAll(re)) names.add(match[1]);
  for (const match of text.matchAll(PARAMETER)) names.add(match[1]);
  // Parameters without annotations: "def f(a, b):" takes the names in the parentheses.
  for (const match of text.matchAll(/\bdef[ \t]+[A-Za-z_]\w*[ \t]*\(([^)]*)\)/g)) {
    for (const part of match[1].split(',')) {
      const name = /^\s*\*{0,2}([A-Za-z_]\w*)/.exec(part)?.[1];
      if (name) names.add(name);
    }
  }
  return [...names];
}

/** The completion at `pos` in `doc`, or null when there is nothing sensible to offer. */
export function pythonCompletions(doc: string, pos: number, explicit: boolean): CompletionResult | null {
  const before = doc.slice(0, pos);

  const member = /(?:([A-Za-z_]\w*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'))\.([\w]*)$/.exec(before);
  if (member) {
    const from = pos - member[3].length;
    const type = member[2] ? 'str' : member[1] ? pyVariableTypes(doc).get(member[1]) : undefined;
    if (!type) return null;
    return { from, options: METHODS_BY_TYPE[type] };
  }

  const word = /\w*$/.exec(before)![0];
  if (!word && !explicit) return null;
  const from = pos - word.length;
  const names = boundNames(doc).map((n): Completion => ({ label: n, type: 'variable' }));
  const keywords: Completion[] = PY_KEYWORDS.map((k) => ({ label: k, type: 'keyword' }));
  const builtins: Completion[] = PY_BUILTINS.map((b) => ({ label: b, type: 'function', detail: 'builtin' }));
  const seen = new Set<string>();
  const options = [...names, ...PY_SNIPPETS, ...keywords, ...builtins].filter((o) => {
    if (seen.has(o.label)) return false;
    seen.add(o.label);
    return true;
  });
  return { from, options };
}

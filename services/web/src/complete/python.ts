// Python completion, computed in the browser from the editor text alone. Like the Java source, it is a
// text-level approximation: types come from literals, constructor calls and annotations in the editor, and
// members come from the tables below. It does not run or analyse the code.

import { snippetCompletion, type Completion, type CompletionResult } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';

export const PY_KEYWORDS = [
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
  'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
];

// name -> signature shown next to it
const BUILTIN_SIGS: Record<string, string> = {
  abs: 'abs(x)', all: 'all(iterable)', any: 'any(iterable)', bool: 'bool(x)', chr: 'chr(i)', dict: 'dict(...)',
  divmod: 'divmod(a, b)', enumerate: 'enumerate(iterable, start=0)', filter: 'filter(fn, iterable)', float: 'float(x)',
  format: 'format(value, spec)', frozenset: 'frozenset(iterable)', getattr: 'getattr(obj, name, default)',
  hasattr: 'hasattr(obj, name)', input: 'input(prompt)', int: 'int(x, base=10)', isinstance: 'isinstance(obj, type)',
  iter: 'iter(iterable)', len: 'len(x)', list: 'list(iterable)', map: 'map(fn, iterable)', max: 'max(iterable, key=None)',
  min: 'min(iterable, key=None)', next: 'next(iterator, default)', open: 'open(path, mode)', ord: 'ord(c)',
  pow: 'pow(base, exp, mod)', print: 'print(*values, sep, end)', range: 'range(start, stop, step)', repr: 'repr(x)',
  reversed: 'reversed(seq)', round: 'round(x, ndigits)', set: 'set(iterable)', sorted: 'sorted(iterable, key=None, reverse=False)',
  str: 'str(x)', sum: 'sum(iterable, start=0)', tuple: 'tuple(iterable)', type: 'type(x)', zip: 'zip(*iterables)',
  bin: 'bin(x)', hex: 'hex(x)', id: 'id(x)', callable: 'callable(x)', super: 'super()', object: 'object()',
  ValueError: 'ValueError(msg)', TypeError: 'TypeError(msg)', KeyError: 'KeyError(key)', IndexError: 'IndexError(msg)',
  Exception: 'Exception(msg)', StopIteration: 'StopIteration', RuntimeError: 'RuntimeError(msg)',
};
export const PY_BUILTINS = Object.keys(BUILTIN_SIGS);

export const PY_SNIPPETS: Completion[] = [
  snippetCompletion('def ${name}(${args}):\n    ${}', { label: 'def', type: 'keyword', detail: 'function', boost: 2 }),
  snippetCompletion('for ${item} in ${iterable}:\n    ${}', { label: 'for', type: 'keyword', detail: 'for loop', boost: 2 }),
  snippetCompletion('for ${i} in range(${n}):\n    ${}', { label: 'forr', type: 'keyword', detail: 'for i in range' }),
  snippetCompletion('for ${i}, ${item} in enumerate(${items}):\n    ${}', { label: 'fore', type: 'keyword', detail: 'for with enumerate' }),
  snippetCompletion('if ${condition}:\n    ${}', { label: 'if', type: 'keyword', detail: 'if block', boost: 2 }),
  snippetCompletion('elif ${condition}:\n    ${}', { label: 'elif', type: 'keyword', detail: 'elif block' }),
  snippetCompletion('else:\n    ${}', { label: 'else', type: 'keyword', detail: 'else block' }),
  snippetCompletion('while ${condition}:\n    ${}', { label: 'while', type: 'keyword', detail: 'while loop' }),
  snippetCompletion('class ${Name}:\n    def __init__(self${, args}):\n        ${}', { label: 'class', type: 'keyword', detail: 'class' }),
  snippetCompletion('try:\n    ${}\nexcept ${Exception} as ${e}:\n    ${}', { label: 'try', type: 'keyword', detail: 'try/except' }),
  snippetCompletion('with ${open(path)} as ${f}:\n    ${}', { label: 'with', type: 'keyword', detail: 'with block' }),
  snippetCompletion('[${x} for ${x} in ${iterable}]', { label: 'listcomp', type: 'keyword', detail: 'list comprehension' }),
  snippetCompletion('{${k}: ${v} for ${k}, ${v} in ${items}}', { label: 'dictcomp', type: 'keyword', detail: 'dict comprehension' }),
  snippetCompletion('lambda ${x}: ${x}', { label: 'lambda', type: 'keyword', detail: 'lambda' }),
  snippetCompletion('if __name__ == "__main__":\n    ${}', { label: 'main', type: 'keyword', detail: 'main guard' }),
];

/** Inserts name(), with the caret inside the parentheses when the call takes arguments. */
function callApply(name: string, hasParams: boolean): Completion['apply'] {
  return (view: EditorView, _c: Completion, from: number, to: number) => {
    const callAlready = view.state.sliceDoc(to, to + 1) === '(';
    const insert = callAlready ? name : `${name}()`;
    const caret = from + (callAlready ? name.length + 1 : name.length + (hasParams ? 1 : 2));
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: caret }, userEvent: 'input.complete' });
  };
}

const METHOD = (name: string, sig: string, returns: string): Completion => ({
  label: name,
  type: 'method',
  detail: returns,
  info: `${sig} -> ${returns}`,
  apply: callApply(name, /\(\s*[^)\s]/.test(sig)),
});
const CONST = (name: string, returns: string): Completion => ({ label: name, type: 'constant', detail: returns });

const STR_METHODS: Completion[] = [
  METHOD('lower', 'lower()', 'str'), METHOD('upper', 'upper()', 'str'), METHOD('strip', 'strip(chars=None)', 'str'),
  METHOD('lstrip', 'lstrip(chars=None)', 'str'), METHOD('rstrip', 'rstrip(chars=None)', 'str'),
  METHOD('split', 'split(sep=None)', 'list[str]'), METHOD('rsplit', 'rsplit(sep=None, maxsplit=-1)', 'list[str]'),
  METHOD('splitlines', 'splitlines()', 'list[str]'), METHOD('join', 'join(iterable)', 'str'),
  METHOD('replace', 'replace(old, new)', 'str'), METHOD('startswith', 'startswith(prefix)', 'bool'),
  METHOD('endswith', 'endswith(suffix)', 'bool'), METHOD('find', 'find(sub)', 'int'), METHOD('rfind', 'rfind(sub)', 'int'),
  METHOD('index', 'index(sub)', 'int'), METHOD('count', 'count(sub)', 'int'), METHOD('format', 'format(*args)', 'str'),
  METHOD('isdigit', 'isdigit()', 'bool'), METHOD('isalpha', 'isalpha()', 'bool'), METHOD('isalnum', 'isalnum()', 'bool'),
  METHOD('isspace', 'isspace()', 'bool'), METHOD('isupper', 'isupper()', 'bool'), METHOD('islower', 'islower()', 'bool'),
  METHOD('title', 'title()', 'str'), METHOD('capitalize', 'capitalize()', 'str'), METHOD('swapcase', 'swapcase()', 'str'),
  METHOD('zfill', 'zfill(width)', 'str'), METHOD('center', 'center(width)', 'str'), METHOD('partition', 'partition(sep)', 'tuple'),
  METHOD('encode', 'encode(encoding)', 'bytes'),
];

const LIST_METHODS: Completion[] = [
  METHOD('append', 'append(x)', 'None'), METHOD('extend', 'extend(iterable)', 'None'), METHOD('insert', 'insert(i, x)', 'None'),
  METHOD('remove', 'remove(x)', 'None'), METHOD('pop', 'pop(i=-1)', 'item'), METHOD('index', 'index(x)', 'int'),
  METHOD('count', 'count(x)', 'int'), METHOD('sort', 'sort(key=None, reverse=False)', 'None'),
  METHOD('reverse', 'reverse()', 'None'), METHOD('clear', 'clear()', 'None'), METHOD('copy', 'copy()', 'list'),
];

const DICT_METHODS: Completion[] = [
  METHOD('get', 'get(key, default=None)', 'value'), METHOD('items', 'items()', 'view'), METHOD('keys', 'keys()', 'view'),
  METHOD('values', 'values()', 'view'), METHOD('pop', 'pop(key, default)', 'value'), METHOD('popitem', 'popitem()', 'tuple'),
  METHOD('setdefault', 'setdefault(key, default=None)', 'value'), METHOD('update', 'update(other)', 'None'),
  METHOD('clear', 'clear()', 'None'), METHOD('copy', 'copy()', 'dict'),
];

const SET_METHODS: Completion[] = [
  METHOD('add', 'add(x)', 'None'), METHOD('discard', 'discard(x)', 'None'), METHOD('remove', 'remove(x)', 'None'),
  METHOD('pop', 'pop()', 'item'), METHOD('union', 'union(*others)', 'set'), METHOD('intersection', 'intersection(*others)', 'set'),
  METHOD('difference', 'difference(*others)', 'set'), METHOD('symmetric_difference', 'symmetric_difference(other)', 'set'),
  METHOD('issubset', 'issubset(other)', 'bool'), METHOD('issuperset', 'issuperset(other)', 'bool'),
  METHOD('update', 'update(*others)', 'None'), METHOD('clear', 'clear()', 'None'), METHOD('copy', 'copy()', 'set'),
];

const TUPLE_METHODS: Completion[] = [METHOD('count', 'count(x)', 'int'), METHOD('index', 'index(x)', 'int')];

const DEQUE_METHODS: Completion[] = [
  METHOD('append', 'append(x)', 'None'), METHOD('appendleft', 'appendleft(x)', 'None'), METHOD('pop', 'pop()', 'item'),
  METHOD('popleft', 'popleft()', 'item'), METHOD('extend', 'extend(iterable)', 'None'), METHOD('rotate', 'rotate(n)', 'None'),
  METHOD('clear', 'clear()', 'None'), METHOD('count', 'count(x)', 'int'),
];

const COUNTER_METHODS: Completion[] = [
  ...DICT_METHODS, METHOD('most_common', 'most_common(n)', 'list[tuple]'), METHOD('elements', 'elements()', 'iterator'),
  METHOD('subtract', 'subtract(other)', 'None'),
];

const METHODS_BY_TYPE: Record<string, Completion[]> = {
  str: STR_METHODS,
  list: LIST_METHODS,
  dict: DICT_METHODS,
  set: SET_METHODS,
  tuple: TUPLE_METHODS,
  deque: DEQUE_METHODS,
  Counter: COUNTER_METHODS,
  defaultdict: DICT_METHODS,
  OrderedDict: [...DICT_METHODS, METHOD('move_to_end', 'move_to_end(key, last=True)', 'None')],
};

// Members of the commonly used standard-library modules, offered after "module."
const MODULES: Record<string, Completion[]> = {
  math: [
    METHOD('sqrt', 'sqrt(x)', 'float'), METHOD('floor', 'floor(x)', 'int'), METHOD('ceil', 'ceil(x)', 'int'),
    METHOD('gcd', 'gcd(a, b)', 'int'), METHOD('lcm', 'lcm(a, b)', 'int'), METHOD('log', 'log(x, base)', 'float'),
    METHOD('log2', 'log2(x)', 'float'), METHOD('log10', 'log10(x)', 'float'), METHOD('exp', 'exp(x)', 'float'),
    METHOD('pow', 'pow(x, y)', 'float'), METHOD('sin', 'sin(x)', 'float'), METHOD('cos', 'cos(x)', 'float'),
    METHOD('tan', 'tan(x)', 'float'), METHOD('fabs', 'fabs(x)', 'float'), METHOD('factorial', 'factorial(n)', 'int'),
    METHOD('comb', 'comb(n, k)', 'int'), METHOD('perm', 'perm(n, k)', 'int'), METHOD('isqrt', 'isqrt(n)', 'int'),
    METHOD('hypot', 'hypot(x, y)', 'float'), METHOD('isclose', 'isclose(a, b)', 'bool'),
    CONST('pi', 'float'), CONST('e', 'float'), CONST('inf', 'float'),
  ],
  random: [
    METHOD('randint', 'randint(a, b)', 'int'), METHOD('random', 'random()', 'float'), METHOD('choice', 'choice(seq)', 'item'),
    METHOD('shuffle', 'shuffle(list)', 'None'), METHOD('sample', 'sample(population, k)', 'list'),
    METHOD('uniform', 'uniform(a, b)', 'float'), METHOD('seed', 'seed(a)', 'None'), METHOD('randrange', 'randrange(start, stop)', 'int'),
  ],
  heapq: [
    METHOD('heappush', 'heappush(heap, item)', 'None'), METHOD('heappop', 'heappop(heap)', 'item'),
    METHOD('heapify', 'heapify(list)', 'None'), METHOD('heappushpop', 'heappushpop(heap, item)', 'item'),
    METHOD('heapreplace', 'heapreplace(heap, item)', 'item'), METHOD('nlargest', 'nlargest(n, iterable)', 'list'),
    METHOD('nsmallest', 'nsmallest(n, iterable)', 'list'), METHOD('merge', 'merge(*iterables)', 'iterator'),
  ],
  collections: [
    METHOD('deque', 'deque(iterable, maxlen)', 'deque'), METHOD('defaultdict', 'defaultdict(default_factory)', 'defaultdict'),
    METHOD('Counter', 'Counter(iterable)', 'Counter'), METHOD('OrderedDict', 'OrderedDict()', 'OrderedDict'),
    METHOD('namedtuple', 'namedtuple(name, fields)', 'type'),
  ],
  itertools: [
    METHOD('permutations', 'permutations(iterable, r)', 'iterator'), METHOD('combinations', 'combinations(iterable, r)', 'iterator'),
    METHOD('product', 'product(*iterables)', 'iterator'), METHOD('chain', 'chain(*iterables)', 'iterator'),
    METHOD('accumulate', 'accumulate(iterable)', 'iterator'), METHOD('groupby', 'groupby(iterable, key)', 'iterator'),
    METHOD('islice', 'islice(iterable, stop)', 'iterator'), METHOD('count', 'count(start)', 'iterator'),
    METHOD('cycle', 'cycle(iterable)', 'iterator'), METHOD('zip_longest', 'zip_longest(*iterables)', 'iterator'),
  ],
  functools: [
    METHOD('reduce', 'reduce(fn, iterable)', 'value'), METHOD('lru_cache', 'lru_cache(maxsize)', 'decorator'),
    METHOD('cache', 'cache', 'decorator'), METHOD('partial', 'partial(fn, *args)', 'callable'),
  ],
  bisect: [
    METHOD('bisect_left', 'bisect_left(a, x)', 'int'), METHOD('bisect_right', 'bisect_right(a, x)', 'int'),
    METHOD('insort', 'insort(a, x)', 'None'),
  ],
  string: [
    CONST('ascii_lowercase', 'str'), CONST('ascii_uppercase', 'str'), CONST('ascii_letters', 'str'),
    CONST('digits', 'str'), CONST('punctuation', 'str'),
  ],
  re: [
    METHOD('match', 'match(pattern, string)', 'Match | None'), METHOD('search', 'search(pattern, string)', 'Match | None'),
    METHOD('findall', 'findall(pattern, string)', 'list'), METHOD('sub', 'sub(pattern, repl, string)', 'str'),
    METHOD('split', 'split(pattern, string)', 'list'), METHOD('compile', 'compile(pattern)', 'Pattern'),
    METHOD('fullmatch', 'fullmatch(pattern, string)', 'Match | None'),
  ],
  json: [
    METHOD('dumps', 'dumps(obj)', 'str'), METHOD('loads', 'loads(text)', 'object'),
    METHOD('dump', 'dump(obj, fp)', 'None'), METHOD('load', 'load(fp)', 'object'),
  ],
  sys: [CONST('argv', 'list[str]'), CONST('maxsize', 'int'), METHOD('exit', 'exit(code)', 'None'), CONST('stdin', 'file'), CONST('stdout', 'file')],
  time: [METHOD('time', 'time()', 'float'), METHOD('sleep', 'sleep(seconds)', 'None'), METHOD('perf_counter', 'perf_counter()', 'float')],
};

const MODULE_NAMES = Object.keys(MODULES);

/** The type a Python annotation names, or null when unknown. */
export function pyTypeFromAnnotation(annotation: string): string | null {
  const base = /^\s*(?:typing\.|collections\.)?([A-Za-z_]\w*)/.exec(annotation)?.[1];
  if (!base) return null;
  const lower = base.toLowerCase();
  if (lower === 'str') return 'str';
  if (lower === 'list') return 'list';
  if (lower === 'dict') return 'dict';
  if (lower === 'set' || lower === 'frozenset') return 'set';
  if (lower === 'tuple') return 'tuple';
  if (lower === 'deque') return 'deque';
  if (lower === 'counter') return 'Counter';
  if (lower === 'defaultdict') return 'defaultdict';
  if (lower === 'ordereddict') return 'OrderedDict';
  return null;
}

// Assignments "name = value" or "name: type = value" at the start of a line (indented or not, also self.name).
const ASSIGNMENT = /^[ \t]*([A-Za-z_]\w*)[ \t]*(?::[ \t]*([^=\n]+?))?[ \t]*=(?!=)[ \t]*([^\n]*)$/gm;
// Function parameters "name: type" inside a def line.
const PARAMETER = /([A-Za-z_]\w*)[ \t]*:[ \t]*([A-Za-z_][\w\[\], .]*)/g;

function typeOfValue(value: string): string | null {
  const v = value.trim();
  if (/^(["']|[rbfuRBFU]{1,2}["'])/.test(v)) return 'str';
  if (/^\[/.test(v) || /^list\(/.test(v) || /^sorted\(/.test(v)) return 'list';
  if (/^\{[^}]*:/.test(v) || /^dict\(/.test(v) || /^\{\s*\}$/.test(v)) return 'dict';
  if (/^set\(/.test(v) || /^frozenset\(/.test(v) || /^\{[^}:]+\}$/.test(v)) return 'set';
  if (/^\(.*,.*\)/.test(v) || /^tuple\(/.test(v)) return 'tuple';
  if (/^(?:collections\.)?deque\(/.test(v)) return 'deque';
  if (/^(?:collections\.)?Counter\(/.test(v)) return 'Counter';
  if (/^(?:collections\.)?defaultdict\(/.test(v)) return 'defaultdict';
  if (/^(?:collections\.)?OrderedDict\(/.test(v)) return 'OrderedDict';
  if (/^(?:input|str)\(/.test(v) || /\.(?:strip|lower|upper|join|replace|format)\([^)]*\)$/.test(v)) return 'str';
  if (/\.split\(/.test(v) || /^list\(/.test(v)) return 'list';
  return null;
}

/** name -> container or string type, from annotations, literals and constructor calls in the text. */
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

// Names bound in the text: assignments, parameters, def and class names, for-loop targets, imports, with/except aliases.
const NAME_BINDINGS = [
  /^[ \t]*([A-Za-z_]\w*)[ \t]*(?::[^=\n]*)?=(?!=)/gm,
  /\bdef[ \t]+([A-Za-z_]\w*)/g,
  /\bclass[ \t]+([A-Za-z_]\w*)/g,
  /\bas[ \t]+([A-Za-z_]\w*)/g,
];

function boundNames(text: string): { names: string[]; funcs: Map<string, boolean> } {
  const names = new Set<string>();
  const funcs = new Map<string, boolean>();
  for (const re of NAME_BINDINGS) for (const match of text.matchAll(re)) names.add(match[1]);
  // Tuple targets: "a, b = ..." and "for i, x in ...".
  for (const match of text.matchAll(/^[ \t]*([A-Za-z_]\w*(?:[ \t]*,[ \t]*[A-Za-z_]\w*)+)[ \t]*=(?!=)/gm)) {
    for (const n of match[1].split(',')) names.add(n.trim());
  }
  for (const match of text.matchAll(/\bfor[ \t]+([A-Za-z_]\w*(?:[ \t]*,[ \t]*[A-Za-z_]\w*)*)[ \t]+in\b/g)) {
    for (const n of match[1].split(',')) names.add(n.trim());
  }
  for (const match of text.matchAll(/\bimport[ \t]+([\w., \t]+)/g)) {
    for (const n of match[1].split(',')) {
      const base = n.trim().split(/\s+/)[0].split('.')[0];
      if (base) names.add(base);
    }
  }
  for (const match of text.matchAll(/\bfrom[ \t]+[\w.]+[ \t]+import[ \t]+([\w, \t]+)/g)) {
    for (const n of match[1].split(',')) {
      const base = n.trim().split(/\s+/)[0];
      if (base) names.add(base);
    }
  }
  for (const match of text.matchAll(PARAMETER)) names.add(match[1]);
  // Parameters without annotations: "def f(a, b):" takes the names in the parentheses.
  for (const match of text.matchAll(/\bdef[ \t]+([A-Za-z_]\w*)[ \t]*\(([^)]*)\)/g)) {
    funcs.set(match[1], /\S/.test(match[2].replace(/\bself\b/g, '').replace(/[,\s]/g, '')));
    for (const part of match[2].split(',')) {
      const name = /^\s*\*{0,2}([A-Za-z_]\w*)/.exec(part)?.[1];
      if (name) names.add(name);
    }
  }
  return { names: [...names], funcs };
}

/** Attributes assigned as self.name inside the text, offered after "self.". */
function selfAttributes(text: string): Completion[] {
  const out = new Map<string, Completion>();
  for (const match of text.matchAll(/\bself\.([A-Za-z_]\w*)[ \t]*(?::[^=\n]*)?=(?!=)/g)) {
    out.set(match[1], { label: match[1], type: 'property', detail: 'attribute' });
  }
  // Methods of any class in the text (a text-level approximation: all defs that take self).
  for (const match of text.matchAll(/\bdef[ \t]+([A-Za-z_]\w*)[ \t]*\(\s*self\b([^)]*)\)/g)) {
    if (match[1].startsWith('__')) continue;
    out.set(match[1], { label: match[1], type: 'method', detail: 'method', apply: callApply(match[1], /\S/.test(match[2].replace(/,/g, ''))) });
  }
  return [...out.values()];
}

function importOptions(before: string): Completion[] | null {
  // "import x" or "from x import y"
  if (/^[ \t]*(?:import|from)[ \t]+[\w., \t]*$/m.test(before.slice(before.lastIndexOf('\n') + 1))) {
    const line = before.slice(before.lastIndexOf('\n') + 1);
    const fromImport = /^[ \t]*from[ \t]+([\w.]+)[ \t]+import[ \t]+[\w, \t]*$/.exec(line);
    if (fromImport) {
      const members = MODULES[fromImport[1]];
      return members ? members.map((m) => ({ label: m.label, type: m.type, detail: m.detail })) : null;
    }
    return MODULE_NAMES.map((m): Completion => ({ label: m, type: 'namespace', detail: 'module' }));
  }
  return null;
}

/** The completion at `pos` in `doc`, or null when there is nothing sensible to offer. */
export function pythonCompletions(doc: string, pos: number, explicit: boolean): CompletionResult | null {
  const before = doc.slice(0, pos);

  const member = /(?:([A-Za-z_]\w*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\]|\}|\)))\.([\w]*)$/.exec(before);
  if (member) {
    const from = pos - member[4].length;
    if (member[1] === 'self') {
      const attrs = selfAttributes(doc);
      return attrs.length ? { from, options: attrs } : null;
    }
    if (member[1] && MODULES[member[1]] && !pyVariableTypes(doc).has(member[1])) return { from, options: MODULES[member[1]] };
    let type: string | undefined;
    if (member[2]) type = 'str';
    else if (member[1]) type = pyVariableTypes(doc).get(member[1]);
    else if (member[3] === ']') type = 'list';
    else if (member[3] === '}') type = 'dict';
    if (!type) return null;
    return { from, options: METHODS_BY_TYPE[type] };
  }

  const imports = importOptions(before);
  if (imports) {
    const w = /\w*$/.exec(before)![0];
    return { from: pos - w.length, options: imports };
  }

  const word = /\w*$/.exec(before)![0];
  if (!word && !explicit) return null;
  const from = pos - word.length;
  const { names, funcs } = boundNames(doc);
  const bound: Completion[] = names.map((n): Completion =>
    funcs.has(n)
      ? { label: n, type: 'function', detail: 'this file', boost: 3, apply: callApply(n, funcs.get(n)!) }
      : { label: n, type: 'variable', boost: 4 },
  );
  const keywords: Completion[] = PY_KEYWORDS.map((k) => ({ label: k, type: 'keyword' }));
  const builtins: Completion[] = PY_BUILTINS.map((b): Completion => {
    const sig = BUILTIN_SIGS[b];
    const isClass = /^[A-Z]/.test(b);
    return { label: b, type: isClass ? 'class' : 'function', detail: 'builtin', info: sig, apply: isClass && !sig.includes('(') ? b : callApply(b, /\([^)]/.test(sig)) };
  });
  const seen = new Set<string>();
  const options = [...bound, ...PY_SNIPPETS, ...keywords, ...builtins].filter((o) => {
    if (seen.has(o.label)) return false;
    seen.add(o.label);
    return true;
  });
  return { from, options };
}

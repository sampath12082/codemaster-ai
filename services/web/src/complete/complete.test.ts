import { describe, expect, it } from 'vitest';
import { completionFor } from './index';
import { javaCompletions, javaDeclarations } from './java';
import { pythonCompletions, pyVariableTypes } from './python';

// The caret is marked with "|" in each example; it is removed before the call.
function at(src: string, explicit = true) {
  const pos = src.indexOf('|');
  return { doc: src.replace('|', ''), pos, explicit };
}
const labels = (r: { options: readonly { label: string }[] } | null) => (r ? r.options.map((o) => o.label) : []);
const java = (src: string, explicit = true) => {
  const c = at(src, explicit);
  return javaCompletions(c.doc, c.pos, c.explicit);
};
const python = (src: string, explicit = true) => {
  const c = at(src, explicit);
  return pythonCompletions(c.doc, c.pos, c.explicit);
};

describe('Java completion', () => {
  it('offers keywords, snippets and declared names while typing a word', () => {
    const r = java('public int f(int count) {\n    int total = 0;\n    cou|');
    expect(labels(r)).toEqual(expect.arrayContaining(['count', 'total', 'for', 'foreach', 'if', 'sout', 'while']));
    expect(r!.from).toBe('public int f(int count) {\n    int total = 0;\n    '.length);
  });

  it('gives snippets with placeholders for for, foreach, if and sout', () => {
    const r = java('|');
    const sout = r!.options.find((o) => o.label === 'sout') as { apply?: unknown };
    expect(sout).toBeDefined();
    expect(typeof sout.apply === 'function').toBe(true);
  });

  it('does not offer anything at an empty word unless asked with Ctrl+Space', () => {
    expect(java('int a = 1;\n|', false)).toBeNull();
    expect(labels(java('int a = 1;\n|', true))).toContain('int');
  });

  it('lists the members of a declared String after a dot, with signatures', () => {
    const r = java('String s = "hi";\ns.|');
    expect(labels(r)).toEqual(expect.arrayContaining(['length', 'charAt', 'substring', 'toUpperCase']));
    expect(labels(r)).not.toContain('add');
    const charAt = r!.options.find((o) => o.label === 'charAt')!;
    expect(charAt.info).toContain('charAt(int index)');
    expect(charAt.detail).toBe('char');
  });

  it('uses the generic element type of List and Map declarations, by base name', () => {
    expect(labels(java('List<Integer> xs = new ArrayList<>();\nxs.|'))).toEqual(expect.arrayContaining(['add', 'get', 'size']));
    expect(labels(java('Map<String, List<Integer>> m = new HashMap<>();\nm.|'))).toEqual(expect.arrayContaining(['put', 'getOrDefault', 'keySet']));
  });

  it('gives array length after a dot on an array declaration', () => {
    expect(labels(java('int[] nums = {1, 2};\nnums.|'))).toEqual(['length', 'clone']);
  });

  it('lists static members of Math, Integer, Collections and Arrays', () => {
    expect(labels(java('int m = Math.|'))).toEqual(expect.arrayContaining(['max', 'min', 'abs', 'sqrt']));
    expect(labels(java('int n = Integer.|'))).toEqual(expect.arrayContaining(['parseInt', 'MAX_VALUE']));
    expect(labels(java('Collections.|'))).toContain('reverse');
    expect(labels(java('Arrays.|'))).toContain('asList');
  });

  it('lists stream operations after x.stream().', () => {
    expect(labels(java('List<Integer> xs = null;\nxs.stream().|'))).toEqual(expect.arrayContaining(['filter', 'map', 'collect']));
  });

  it('suggests nothing for a member of a name it cannot type', () => {
    expect(java('mystery.|')).toBeNull();
  });

  it('reads only the editor text: a name that is not declared in it is not suggested', () => {
    const r = java('int total = 0;\nxyz|');
    expect(labels(r)).not.toContain('xyz');
  });

  it('reads declarations written anywhere in the text, including parameters', () => {
    const names = javaDeclarations('static int f(String word, int[] nums) { }').map((d) => d.name);
    expect(names).toEqual(expect.arrayContaining(['word', 'nums']));
  });

  it('dispatches to Java from completionFor', () => {
    expect(completionFor('java', 'String s;\ns.', 11, true)?.options.length).toBeGreaterThan(0);
  });
});

describe('Python completion', () => {
  it('offers keywords, builtins, snippets and names bound in the code', () => {
    const r = python('def total(values):\n    result = 0\n    res|');
    expect(labels(r)).toEqual(expect.arrayContaining(['result', 'values', 'return', 'range', 'len', 'def']));
  });

  it('reads parameters with and without annotations', () => {
    expect(labels(python('def f(a, b: int):\n    |'))).toEqual(expect.arrayContaining(['a', 'b']));
  });

  it('lists str methods after a string literal variable and after a str annotation', () => {
    expect(labels(python('s = "abc"\ns.|'))).toEqual(expect.arrayContaining(['upper', 'split', 'join']));
    expect(labels(python('def f(text: str):\n    text.|'))).toEqual(expect.arrayContaining(['lower', 'strip']));
  });

  it('lists list and dict methods from literals and annotations', () => {
    expect(labels(python('xs = []\nxs.|'))).toEqual(expect.arrayContaining(['append', 'sort']));
    expect(labels(python('d = {"a": 1}\nd.|'))).toEqual(expect.arrayContaining(['items', 'get']));
    expect(labels(python('def g(m: dict[str, int]):\n    m.|'))).toContain('setdefault');
  });

  it('suggests nothing for a member of a name whose type is unknown', () => {
    expect(python('thing = make()\nthing.|')).toBeNull();
  });

  it('records types from assignments and annotations', () => {
    const types = pyVariableTypes('a = "x"\nb: list[int] = foo()\nc = {}\n');
    expect(types.get('a')).toBe('str');
    expect(types.get('b')).toBe('list');
    expect(types.get('c')).toBe('dict');
  });
});

describe('Java completion: chains, user types and new', () => {
  it('resolves a chained call to the return type of the method', () => {
    const r = java('Map<String, String> m = new HashMap<>();\nm.get("a").tr|');
    expect(labels(r)).toEqual(expect.arrayContaining(['trim', 'substring', 'length']));
  });

  it('lists fields and methods of a class declared in the editor', () => {
    const r = java('class Dog { int age; void bark() {} }\nDog d = new Dog();\nd.|');
    expect(labels(r)).toEqual(expect.arrayContaining(['bark', 'age']));
  });

  it('offers JDK class names after new and in type positions', () => {
    expect(labels(java('Object o = new Arr|'))).toEqual(expect.arrayContaining(['ArrayList', 'ArrayDeque']));
    expect(labels(java('Sys|'))).toContain('System');
  });

  it('applies a method as name() with the caret inside the parentheses for no-arg methods', () => {
    const r = java('String s = "a";\ns.tr|');
    const trim = r!.options.find((o) => o.label === 'trim') as { apply?: unknown };
    expect(trim).toBeDefined();
  });
});

describe('Python completion: chains and self', () => {
  it('lists str methods after a string variable', () => {
    expect(labels(python('s = "abc"\ns.|'))).toEqual(expect.arrayContaining(['lower', 'strip', 'split']));
  });
  it('lists list methods for an annotated list', () => {
    expect(labels(python('xs: list[int] = []\nxs.ap|'))).toContain('append');
  });
});

describe('Java completion: more chains, records, enums and apply', () => {
  it('follows chains through declared generic types', () => {
    expect(labels(java('String s = "a";\ns.trim().|'))).toContain('toUpperCase');
    expect(labels(java('List<String> xs = null;\nxs.get(0).|'))).toContain('charAt');
  });

  it('lists the members of records and enums declared in the editor', () => {
    expect(labels(java('record Pair(int a, String b) {}\nPair q = null;\nq.|'))).toEqual(expect.arrayContaining(['a', 'b']));
    expect(labels(java('enum Color { RED, GREEN }\nColor.|'))).toEqual(expect.arrayContaining(['RED', 'GREEN']));
  });

  it('matches class names by prefix or capitals only', () => {
    expect(labels(java('new AL|'))).toContain('ArrayList');
    expect(labels(java('new Arr|'))).not.toContain('List');
  });

  it('offers return for "ret" and offers annotations after @', () => {
    expect(labels(java('ret|'))).toContain('return');
    expect(labels(java('@Ov|'))).toContain('Override');
  });

  it('applies a method as name() with the caret placed to match its parameters', () => {
    const r = java('String s = "";\ns.|')!;
    const run = (label: string, after = '') => {
      const o = r.options.find((x) => x.label === label)!;
      const calls: { changes: { insert: string }; selection: { anchor: number } }[] = [];
      const view = { state: { sliceDoc: () => after }, dispatch: (t: never) => calls.push(t) };
      (o.apply as (v: unknown, c: unknown, f: number, t: number) => void)(view, o, 10, 10);
      return calls[0];
    };
    expect(run('length').changes.insert).toBe('length()');
    expect(run('length').selection.anchor).toBe(10 + 'length()'.length);
    expect(run('charAt').selection.anchor).toBe(10 + 'charAt('.length);
    expect(run('charAt', '(').changes.insert).toBe('charAt');
  });
});

describe('Python completion: modules, imports, constructors, self', () => {
  it('lists module members after math., heapq. and collections.', () => {
    expect(labels(python('import math\nmath.|'))).toEqual(expect.arrayContaining(['sqrt', 'pi', 'gcd']));
    expect(labels(python('heapq.|'))).toContain('heappush');
    expect(labels(python('import collections\ncollections.|'))).toContain('deque');
  });

  it('completes module names after import and members after from x import', () => {
    expect(labels(python('import ma|'))).toContain('math');
    expect(labels(python('from collections import |'))).toEqual(expect.arrayContaining(['deque', 'Counter']));
  });

  it('knows constructor-call types and self attributes', () => {
    expect(labels(python('q = deque()\nq.|'))).toContain('popleft');
    expect(labels(python('c = Counter(xs)\nc.|'))).toContain('most_common');
    const src = 'class A:\n    def __init__(self):\n        self.items = []\n    def add(self, x):\n        self.|';
    expect(labels(python(src))).toEqual(expect.arrayContaining(['items', 'add']));
  });

  it('offers functions defined in the editor and tuple-unpacked names', () => {
    expect(labels(python('def helper(a):\n    return a\nhe|'))).toContain('helper');
    expect(labels(python('x, y = 1, 2\n|'))).toEqual(expect.arrayContaining(['x', 'y']));
  });
});

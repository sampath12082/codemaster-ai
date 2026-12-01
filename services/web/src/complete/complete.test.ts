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

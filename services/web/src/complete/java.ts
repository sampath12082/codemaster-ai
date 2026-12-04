// Java completion, computed in the browser from the editor text alone. It is a text-level approximation:
// types come from declarations written in the editor (including classes, records and enums declared there), and
// members come from the tables in jdk.ts. Chains such as `map.get(k).trim().` are followed through the declared
// generic types. It does not compile the code, resolve imports, or know any class outside those tables.

import { snippetCompletion, type Completion, type CompletionResult } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import { CLASS_NAMES, OBJECT, STATIC_CLASSES, TYPE_MEMBERS, TYPE_PARAMS, type Member } from './jdk';

export const JAVA_KEYWORDS = [
  'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'continue', 'default', 'do',
  'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'if', 'implements', 'import', 'instanceof',
  'int', 'interface', 'long', 'new', 'null', 'package', 'private', 'protected', 'public', 'record', 'return', 'short',
  'static', 'super', 'switch', 'this', 'throw', 'throws', 'try', 'var', 'void', 'volatile', 'while', 'true', 'false',
  'synchronized', 'sealed', 'permits', 'yield',
];

export const JAVA_SNIPPETS: Completion[] = [
  snippetCompletion('for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n    ${}\n}', {
    label: 'for',
    type: 'keyword',
    detail: 'counted loop',
  }),
  snippetCompletion('for (${Type} ${item} : ${collection}) {\n    ${}\n}', {
    label: 'foreach',
    type: 'keyword',
    detail: 'enhanced for loop',
  }),
  snippetCompletion('if (${condition}) {\n    ${}\n}', { label: 'if', type: 'keyword', detail: 'if block' }),
  snippetCompletion('if (${condition}) {\n    ${}\n} else {\n    \n}', { label: 'ifelse', type: 'keyword', detail: 'if / else' }),
  snippetCompletion('while (${condition}) {\n    ${}\n}', { label: 'while', type: 'keyword', detail: 'while loop' }),
  snippetCompletion('try {\n    ${}\n} catch (${Exception} ${e}) {\n    \n}', { label: 'try', type: 'keyword', detail: 'try / catch' }),
  snippetCompletion('switch (${value}) {\n    case ${1}:\n        ${}\n        break;\n    default:\n        break;\n}', {
    label: 'switch',
    type: 'keyword',
    detail: 'switch statement',
  }),
  snippetCompletion('public static void main(String[] args) {\n    ${}\n}', { label: 'main', type: 'keyword', detail: 'main method' }),
  snippetCompletion('System.out.println(${});', { label: 'sout', type: 'keyword', detail: 'System.out.println' }),
];

const ANNOTATIONS = ['Override', 'FunctionalInterface', 'SuppressWarnings', 'Deprecated', 'SafeVarargs'];

const PRIMITIVES = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short']);
const NOT_A_TYPE = new Set(['return', 'new', 'else', 'throw', 'case', 'yield', 'assert', 'import', 'package', 'instanceof', 'extends', 'implements']);
const NOT_A_NAME = new Set(['if', 'while', 'for', 'switch', 'catch', 'synchronized', 'return', 'new', 'super', 'this']);

// "Type name" followed by = ; , ) or [ or : : a local, a field or a parameter.
const DECLARATION = /\b((?:[A-Za-z_$][\w$.]*)(?:<[^;(){}=]*?>)?(?:\[\])*)\s+([a-z_$][\w$]*)\s*(?=[=;,)\[:])/g;

// A method declaration: a return type followed by a name and "(".
const METHOD_DECL = /\b(?:public|private|protected|static|final|\s)*[A-Za-z_$][\w$<>,\[\]]*\s+([a-z_$][\w$]*)\s*\(/g;

/** The base type name: "List<Integer>" becomes "List", "int[][]" becomes "array". */
export function javaTypeBase(type: string): string {
  if (type.includes('[')) return 'array';
  return type.replace(/<.*$/, '').split('.').pop() ?? type;
}

export interface Declared {
  name: string;
  type: string;
}

interface RawDecl extends Declared {
  at: number; // index of the character after the name (the = ; , ) [ or :)
  end: number;
}

function rawDeclarations(text: string): RawDecl[] {
  const out: RawDecl[] = [];
  for (const match of text.matchAll(DECLARATION)) {
    const type = match[1];
    if (JAVA_KEYWORDS.includes(type) && !PRIMITIVES.has(type) && type !== 'var') continue;
    const end = (match.index ?? 0) + match[0].length;
    out.push({ name: match[2], type, at: end, end });
  }
  return out;
}

/**
 * Every "Type name" declaration in the text. For a repeated name the declaration nearest before `pos` wins when
 * a position is given (so a parameter in one method does not hide a local of another type later), else the first.
 */
export function javaDeclarations(text: string, pos?: number): Declared[] {
  return [...pickDeclarations(rawDeclarations(text), pos).values()].map(({ name, type }) => ({ name, type }));
}

function pickDeclarations(all: RawDecl[], pos?: number): Map<string, RawDecl> {
  const seen = new Map<string, RawDecl>();
  for (const d of all) {
    const prev = seen.get(d.name);
    if (!prev) seen.set(d.name, d);
    else if (pos !== undefined && d.at <= pos && (prev.at > pos || d.at > prev.at)) seen.set(d.name, d);
  }
  return seen;
}

function methodNames(text: string): string[] {
  return [...new Set([...text.matchAll(METHOD_DECL)].map((x) => x[1]))].filter((n) => !JAVA_KEYWORDS.includes(n));
}

// ---------------------------------------------------------------------------------------------- types

interface JType {
  base: string;
  args: JType[];
}
const OBJECT_TYPE: JType = { base: 'Object', args: [] };

function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '<') depth++;
    else if (ch === '>') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

function parseType(raw: string): JType | null {
  let s = raw.replace(/\s*\(field\)\s*$/, '').replace(/\bfinal\s+/g, '').trim();
  s = s.replace(/^\?\s*(?:extends|super)\s+/, '');
  if (s === '?') return OBJECT_TYPE;
  if (!s) return null;
  if (s.endsWith('[]')) {
    const inner = parseType(s.slice(0, -2));
    return { base: 'array', args: inner ? [inner] : [] };
  }
  const lt = s.indexOf('<');
  const head = (lt < 0 ? s : s.slice(0, lt)).trim();
  const base = head.split('.').pop() ?? head;
  if (!/^[A-Za-z_$][\w$]*$/.test(base)) return null;
  let args: JType[] = [];
  if (lt >= 0 && s.endsWith('>')) args = splitTop(s.slice(lt + 1, -1)).map((a) => parseType(a) ?? OBJECT_TYPE);
  return { base, args };
}

function substitute(t: JType, params: string[], args: JType[]): JType | null {
  const i = params.indexOf(t.base);
  if (t.args.length === 0 && i >= 0) return args[i] ?? null;
  if (t.args.length === 0 && /^[A-Z]$/.test(t.base)) return null; // an unresolved type variable
  return { base: t.base, args: t.args.map((a) => substitute(a, params, args) ?? OBJECT_TYPE) };
}

// ----------------------------------------------------------------------------------- user-declared types

interface UserMember extends Member {
  isStatic: boolean;
}
interface UserType {
  name: string;
  kind: string;
  start: number;
  end: number;
  members: UserMember[];
  constants: string[];
}

function skipLiteral(text: string, i: number): number {
  // Returns the index just past a string, char literal or comment starting at i, or i when there is none.
  const c = text[i];
  if (c === '"' || c === "'") {
    let j = i + 1;
    while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
    return j + 1;
  }
  if (c === '/' && text[i + 1] === '/') {
    const nl = text.indexOf('\n', i);
    return nl < 0 ? text.length : nl;
  }
  if (c === '/' && text[i + 1] === '*') {
    const e = text.indexOf('*/', i + 2);
    return e < 0 ? text.length : e + 2;
  }
  return i;
}

function matchBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; ) {
    const skipped = skipLiteral(text, i);
    if (skipped !== i) {
      i = skipped;
      continue;
    }
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
    i++;
  }
  return text.length; // an unclosed body: the class runs to the end of the text, as while it is being typed
}

function topLevel(body: string): string {
  let d = 0;
  let out = '';
  for (let i = 0; i < body.length; ) {
    const skipped = skipLiteral(body, i);
    if (skipped !== i) {
      if (d === 0) out += body.slice(i, skipped);
      i = skipped;
      continue;
    }
    const ch = body[i++];
    if (ch === '{') {
      if (d === 0) out += '{';
      d++;
    } else if (ch === '}') {
      d--;
      if (d === 0) out += '}';
    } else if (d === 0) out += ch;
  }
  return out;
}

const TYPE_DECL = /\b(class|interface|enum|record)\s+([A-Za-z_$][\w$]*)\s*(?:<[^{(]*?>)?\s*(?:\(([^)]*)\))?[^{;]*\{/g;
const MODS = '((?:(?:public|private|protected|static|final|abstract|synchronized|default|native|volatile|transient)\\s+)*)';
const TYPE_RE = '([A-Za-z_$][\\w$.]*(?:<[^;(){}=]*?>)?(?:\\[\\])*)';
const MEMBER_METHOD = new RegExp(`${MODS}(?:<[^>]*>\\s+)?${TYPE_RE}\\s+([A-Za-z_$][\\w$]*)\\s*\\(([^)]*)\\)`, 'g');
const MEMBER_FIELD = new RegExp(`${MODS}${TYPE_RE}\\s+([A-Za-z_$][\\w$]*)\\s*(?=[=;,])`, 'g');

function parseUserTypes(doc: string): UserType[] {
  const types: UserType[] = [];
  for (const mt of doc.matchAll(TYPE_DECL)) {
    const open = (mt.index ?? 0) + mt[0].length - 1;
    const end = matchBrace(doc, open);
    let body = topLevel(doc.slice(open + 1, end));
    const t: UserType = { name: mt[2], kind: mt[1], start: open, end, members: [], constants: [] };
    if (mt[1] === 'enum') {
      const semi = body.indexOf(';');
      const consts = semi < 0 ? body : body.slice(0, semi);
      for (const part of splitTopComma(consts)) {
        const c = /^\s*([A-Za-z_$][\w$]*)/.exec(part);
        if (c) t.constants.push(c[1]);
      }
      body = semi < 0 ? '' : body.slice(semi + 1);
    }
    if (mt[1] === 'record' && mt[3]) {
      for (const comp of splitTopComma(mt[3])) {
        const c = /([A-Za-z_$][\w$.<>,\[\]? ]*?)\s+([A-Za-z_$][\w$]*)\s*$/.exec(comp.trim());
        if (c) t.members.push({ name: c[2], sig: `${c[2]}()`, returns: c[1].trim(), isStatic: false });
      }
    }
    for (const mm of body.matchAll(MEMBER_METHOD)) {
      const [, mods, ret, name, params] = mm;
      if (NOT_A_TYPE.has(ret) || NOT_A_NAME.has(name)) continue;
      t.members.push({ name, sig: `${name}(${params.trim()})`, returns: ret, isStatic: /\bstatic\b/.test(mods) });
    }
    for (const fm of body.matchAll(MEMBER_FIELD)) {
      const [, mods, type, name] = fm;
      if (NOT_A_TYPE.has(type) || NOT_A_NAME.has(name) || type.includes('(')) continue;
      t.members.push({ name, sig: name, returns: `${type} (field)`, isStatic: /\bstatic\b/.test(mods) });
    }
    types.push(t);
  }
  return types;
}

function splitTopComma(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '<' || ch === '{') depth++;
    else if (ch === ')' || ch === '>' || ch === '}') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

// ------------------------------------------------------------------------------------ expression chains

interface Seg {
  kind: 'name' | 'call' | 'index' | 'string' | 'new';
  name: string;
  targs?: string;
}

function matchBack(s: string, idx: number, open: string, close: string): number {
  let depth = 0;
  for (let i = idx; i >= 0; i--) {
    if (s[i] === close) depth++;
    else if (s[i] === open && --depth === 0) return i;
  }
  return -1;
}

/** Splits the expression that ends just before the "." at `dot` into its chain of names, calls and indexes. */
function parseReceiver(s: string, dot: number): Seg[] | null {
  const segs: Seg[] = [];
  let i = dot;
  for (let guard = 0; guard < 40; guard++) {
    while (i > 0 && /\s/.test(s[i - 1])) i--;
    const c = s[i - 1];
    if (c === undefined) return null;
    if (c === ')') {
      const open = matchBack(s, i - 1, '(', ')');
      if (open < 0) return null;
      let j = open;
      while (j > 0 && /\s/.test(s[j - 1])) j--;
      let targs: string | undefined;
      if (s[j - 1] === '>') {
        const lt = matchBack(s, j - 1, '<', '>');
        if (lt < 0) return null;
        targs = s.slice(lt, j);
        j = lt;
      }
      const m = /([A-Za-z_$][\w$]*)$/.exec(s.slice(0, j));
      if (!m) return null; // a parenthesised expression or a cast
      const start = j - m[1].length;
      const before = s.slice(0, start);
      if (/\bnew\s+$/.test(before)) {
        segs.unshift({ kind: 'new', name: m[1], targs });
        return segs;
      }
      segs.unshift({ kind: 'call', name: m[1] });
      i = start;
    } else if (c === ']') {
      const open = matchBack(s, i - 1, '[', ']');
      if (open < 0) return null;
      segs.unshift({ kind: 'index', name: '' });
      i = open;
      continue;
    } else if (c === '"') {
      let j = i - 2;
      while (j >= 0 && !(s[j] === '"' && s[j - 1] !== '\\')) j--;
      if (j < 0) return null;
      segs.unshift({ kind: 'string', name: '' });
      return segs;
    } else if (/[\w$]/.test(c)) {
      let j = i;
      while (j > 0 && /[\w$]/.test(s[j - 1])) j--;
      segs.unshift({ kind: 'name', name: s.slice(j, i) });
      i = j;
    } else return null;
    let k = i;
    while (k > 0 && /\s/.test(s[k - 1])) k--;
    if (s[k - 1] === '.') i = k - 1;
    else return segs;
  }
  return null;
}

interface Ctx {
  doc: string;
  pos: number;
  users: UserType[];
  decls: Map<string, RawDecl>;
  depth: number;
}

function userType(ctx: Ctx, name: string): UserType | undefined {
  return ctx.users.find((u) => u.name === name);
}

function enclosing(ctx: Ctx): UserType | undefined {
  const inside = ctx.users.filter((u) => u.start < ctx.pos && ctx.pos <= u.end);
  return inside.sort((a, b) => b.start - a.start)[0];
}

function varType(ctx: Ctx, name: string): JType | null {
  const d = ctx.decls.get(name);
  if (!d) return null;
  if (d.type !== 'var') return parseType(d.type);
  if (ctx.depth > 3) return null;
  const sub: Ctx = { ...ctx, depth: ctx.depth + 1 };
  const c = ctx.doc[d.at];
  if (c === '=') {
    const semi = ctx.doc.indexOf(';', d.at);
    return exprType(sub, ctx.doc.slice(d.at + 1, semi < 0 ? undefined : semi));
  }
  if (c === ':') {
    const close = matchForParen(ctx.doc, d.at);
    const it = exprType(sub, ctx.doc.slice(d.at + 1, close));
    return it && it.args[0] ? it.args[0] : null;
  }
  return null;
}

function matchForParen(doc: string, from: number): number {
  let depth = 0;
  for (let i = from; i < doc.length; i++) {
    if (doc[i] === '(') depth++;
    else if (doc[i] === ')') {
      if (depth === 0) return i;
      depth--;
    }
  }
  return doc.length;
}

function exprType(ctx: Ctx, expr: string): JType | null {
  const e = expr.trim();
  if (!e) return null;
  if (/^"(?:[^"\\\n]|\\.)*"$/.test(e)) return { base: 'String', args: [] };
  const segs = parseReceiver(e + '.', e.length);
  const r = segs && resolveChain(ctx, segs);
  return r ? r.type : null;
}

function isClassName(ctx: Ctx, name: string): boolean {
  return name in STATIC_CLASSES || userType(ctx, name) !== undefined;
}

interface Resolved {
  type: JType;
  isStatic: boolean;
}

function membersOf(ctx: Ctx, r: Resolved): Member[] | null {
  const u = userType(ctx, r.type.base);
  if (u) {
    if (r.isStatic) {
      return [
        ...u.constants.map((c): Member => ({ name: c, sig: c, returns: `${u.name} (field)` })),
        ...u.members.filter((x) => x.isStatic),
      ];
    }
    return [...u.members.filter((x) => !x.isStatic), ...OBJECT];
  }
  if (r.isStatic) return STATIC_CLASSES[r.type.base] ?? null;
  return TYPE_MEMBERS[r.type.base] ?? null;
}

function resolveChain(ctx: Ctx, segs: Seg[]): Resolved | null {
  let cur: Resolved | null = null;
  for (let n = 0; n < segs.length; n++) {
    const sg = segs[n];
    if (n === 0) {
      if (sg.kind === 'string') cur = { type: { base: 'String', args: [] }, isStatic: false };
      else if (sg.kind === 'new') {
        const t = parseType(sg.name + (sg.targs && sg.targs !== '<>' ? sg.targs : ''));
        if (!t) return null;
        cur = { type: t, isStatic: false };
      } else if (sg.kind === 'name') {
        if (sg.name === 'this') {
          const u = enclosing(ctx);
          if (!u) return null;
          cur = { type: { base: u.name, args: [] }, isStatic: false };
        } else {
          const v = varType(ctx, sg.name);
          if (v) cur = { type: v, isStatic: false };
          else if (isClassName(ctx, sg.name)) cur = { type: { base: sg.name, args: [] }, isStatic: true };
          else return null;
        }
      } else if (sg.kind === 'call') {
        const method = ctx.users.flatMap((u) => u.members).find((x) => x.name === sg.name && x.sig.includes('('));
        const t = method && parseType(method.returns);
        if (!t) return null;
        cur = { type: t, isStatic: false };
      } else return null;
      continue;
    }
    if (!cur) return null;
    if (sg.kind === 'index') {
      const el: JType | undefined = cur.type.base === 'array' ? cur.type.args[0] : undefined;
      if (!el) return null;
      cur = { type: el, isStatic: false };
      continue;
    }
    if (sg.kind !== 'name' && sg.kind !== 'call') return null;
    const table = membersOf(ctx, cur);
    const mem = table?.find((x) => x.name === sg.name);
    if (!mem) return null;
    const ret = parseType(mem.returns);
    if (!ret) return null;
    const params = TYPE_PARAMS[cur.type.base] ?? [];
    const out = substitute(ret, params, cur.type.args);
    if (!out) return null;
    cur = { type: out, isStatic: false };
  }
  return cur;
}

// ------------------------------------------------------------------------------------------ completions

function memberApply(name: string, hasParams: boolean): Completion['apply'] {
  return (view: EditorView, _c: Completion, from: number, to: number) => {
    const callAlready = view.state.sliceDoc(to, to + 1) === '(';
    const insert = callAlready ? name : `${name}()`;
    const caret = from + (callAlready ? name.length + 1 : name.length + (hasParams ? 1 : 2));
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: caret }, userEvent: 'input.complete' });
  };
}

function memberOptions(members: Member[], recv?: JType): Completion[] {
  const groups = new Map<string, Member[]>();
  for (const x of members) groups.set(x.name, [...(groups.get(x.name) ?? []), x]);
  return [...groups].map(([name, overloads]): Completion => {
    const first = overloads[0];
    const isCall = overloads.some((o) => o.sig.includes('('));
    const hasParams = overloads.some((o) => /\([^)]/.test(o.sig));
    const shown = (returns: string): string => {
      const rt = parseType(returns);
      const sub = rt && recv ? substitute(rt, TYPE_PARAMS[recv.base] ?? [], recv.args) : rt;
      return (sub ? typeText(sub) : returns).replace(/ \(field\)$/, '');
    };
    return {
      label: name,
      type: isCall ? 'method' : 'property',
      detail: shown(first.returns),
      info: overloads.map((o) => `${o.sig} : ${o.returns.replace(/ \(field\)$/, '')}`).join('\n'),
      apply: isCall ? memberApply(name, hasParams) : name,
    };
  });
}

function uniqueByLabel(options: Completion[]): Completion[] {
  const seen = new Set<string>();
  return options.filter((o) => {
    if (seen.has(o.label)) return false;
    seen.add(o.label);
    return true;
  });
}

/** A JDK class is offered when the typed word starts it, or spells its capitals (ALL for ArrayList). Not fuzzily. */
function matchesClass(name: string, word: string): boolean {
  if (!word) return true;
  const w = word.toLowerCase();
  if (name.toLowerCase().startsWith(w)) return true;
  return word.length > 1 && name.replace(/[^A-Z]/g, '').toLowerCase().startsWith(w);
}

function typeText(t: JType): string {
  return t.args.length ? `${t.base}<${t.args.map(typeText).join(', ')}>` : t.base;
}

function buildCtx(doc: string, pos: number): Ctx {
  return { doc, pos, users: parseUserTypes(doc), decls: pickDeclarations(rawDeclarations(doc), pos), depth: 0 };
}

/**
 * The completion at `pos` (a caret offset in `doc`), or null when there is nothing sensible to offer.
 * `explicit` is true for Ctrl+Space, which also offers results at an empty word.
 */
export function javaCompletions(doc: string, pos: number, explicit: boolean): CompletionResult | null {
  const before = doc.slice(0, pos);

  // After an annotation sign: the common annotations.
  const annotation = /@([A-Za-z]*)$/.exec(before);
  if (annotation) {
    return { from: pos - annotation[1].length, options: ANNOTATIONS.map((a): Completion => ({ label: a, type: 'class' })) };
  }

  // After a dot: members of the receiver. Follows chains such as "map.get(k).trim()." through the declared types.
  const dotted = /\.([\w$]*)$/.exec(before);
  if (dotted) {
    const from = pos - dotted[1].length;
    const segs = parseReceiver(before, from - 1);
    if (!segs) return null;
    const ctx = buildCtx(doc, pos);
    const resolved = resolveChain(ctx, segs);
    if (!resolved) return null;
    const members = membersOf(ctx, resolved);
    if (!members) return null;
    return { from, options: memberOptions(members, resolved.isStatic ? undefined : resolved.type) };
  }

  const word = /[\w$]*$/.exec(before)![0];
  if (!word && !explicit) return null;
  const from = pos - word.length;
  const ctx = buildCtx(doc, pos);

  // After "new": the types that can be constructed.
  if (/\bnew\s+[\w$]*$/.test(before)) {
    const jdk = CLASS_NAMES.filter(([n, , instantiable]) => instantiable && matchesClass(n, word)).map(([n, pkg]): Completion => ({ label: n, type: 'class', detail: pkg, boost: 2 }));
    const own = ctx.users.filter((u) => u.kind !== 'interface').map((u): Completion => ({ label: u.name, type: 'class', detail: 'this file', boost: 4 }));
    return { from, options: uniqueByLabel([...own, ...jdk]) };
  }

  const declared = [...ctx.decls.values()].map((d): Completion => ({ label: d.name, type: 'variable', detail: d.type, boost: 4 }));
  const methods = methodNames(doc).map((n): Completion => ({ label: n, type: 'function', boost: 3 }));
  const own = ctx.users.map((u): Completion => ({ label: u.name, type: u.kind === 'interface' ? 'interface' : u.kind === 'enum' ? 'enum' : 'class', detail: 'this file', boost: 2 }));
  const jdk = CLASS_NAMES.filter(([n]) => matchesClass(n, word)).map(([n, pkg]): Completion => ({ label: n, type: 'class', detail: pkg, boost: 1 }));
  const keywords: Completion[] = JAVA_KEYWORDS.map((k) => ({ label: k, type: 'keyword' }));
  return { from, options: uniqueByLabel([...declared, ...methods, ...own, ...JAVA_SNIPPETS, ...keywords, ...jdk]) };
}

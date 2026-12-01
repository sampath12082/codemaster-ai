// Java completion, computed in the browser from the editor text alone. It is a text-level approximation:
// types come from declarations written in the editor, and members come from the small tables in jdk.ts.
// It does not compile the code, resolve imports, or know any class outside those tables.

import { snippetCompletion, type Completion, type CompletionResult } from '@codemirror/autocomplete';
import { STATIC_CLASSES, TYPE_MEMBERS, type Member } from './jdk';

export const JAVA_KEYWORDS = [
  'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'continue', 'default', 'do',
  'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'if', 'implements', 'import', 'instanceof',
  'int', 'interface', 'long', 'new', 'null', 'package', 'private', 'protected', 'public', 'record', 'return', 'short',
  'static', 'super', 'switch', 'this', 'throw', 'throws', 'try', 'var', 'void', 'volatile', 'while', 'true', 'false',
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
  snippetCompletion('System.out.println(${});', { label: 'sout', type: 'keyword', detail: 'System.out.println' }),
];

const PRIMITIVES = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short']);

// "Type name" followed by = ; , ) or [ : a local, a field or a parameter.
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

/** Every "Type name" declaration in the text, first one wins for a repeated name. */
export function javaDeclarations(text: string): Declared[] {
  const seen = new Map<string, string>();
  for (const match of text.matchAll(DECLARATION)) {
    const type = match[1];
    const name = match[2];
    if (JAVA_KEYWORDS.includes(type) && !PRIMITIVES.has(type) && type !== 'var') continue;
    if (!seen.has(name)) seen.set(name, type);
  }
  return [...seen].map(([name, type]) => ({ name, type }));
}

function methodNames(text: string): string[] {
  return [...new Set([...text.matchAll(METHOD_DECL)].map((x) => x[1]))].filter((n) => !JAVA_KEYWORDS.includes(n));
}

function memberOption(m: Member): Completion {
  const isCall = m.sig.includes('(');
  return {
    label: m.name,
    type: isCall ? 'method' : 'property',
    detail: m.returns,
    info: `${m.sig} : ${m.returns}`,
    apply: isCall ? `${m.name}(` : m.name,
  };
}

function uniqueByLabel(options: Completion[]): Completion[] {
  const seen = new Set<string>();
  return options.filter((o) => {
    if (seen.has(o.label)) return false;
    seen.add(o.label);
    return true;
  });
}

/**
 * The completion at `pos` (a caret offset in `doc`), or null when there is nothing sensible to offer.
 * `explicit` is true for Ctrl+Space, which also offers results at an empty word.
 */
export function javaCompletions(doc: string, pos: number, explicit: boolean): CompletionResult | null {
  const before = doc.slice(0, pos);

  // After a dot: members of the receiver. Covers "name.", "\"text\"." and "x.stream()." for streams.
  const member = /(?:([A-Za-z_$][\w$]*)|("(?:[^"\\\n]|\\.)*"))\.([\w$]*)$/.exec(before);
  if (member) {
    const from = pos - member[3].length;
    const name = member[1];
    if (!name) return { from, options: uniqueByLabel((TYPE_MEMBERS.String ?? []).map(memberOption)) };
    if (STATIC_CLASSES[name] && !javaDeclarations(doc).some((d) => d.name === name)) {
      return { from, options: uniqueByLabel(STATIC_CLASSES[name].map(memberOption)) };
    }
    const declared = javaDeclarations(doc).find((d) => d.name === name);
    if (!declared) return null;
    const table = TYPE_MEMBERS[javaTypeBase(declared.type)];
    if (!table) return null;
    return { from, options: uniqueByLabel(table.map(memberOption)) };
  }
  if (/\.stream\(\)\.([\w$]*)$/.test(before)) {
    const from = pos - /([\w$]*)$/.exec(before)![1].length;
    return { from, options: uniqueByLabel(TYPE_MEMBERS.Stream.map(memberOption)) };
  }

  const word = /[\w$]*$/.exec(before)![0];
  if (!word && !explicit) return null;
  const from = pos - word.length;
  const declared = javaDeclarations(doc).map((d): Completion => ({
    label: d.name,
    type: 'variable',
    detail: d.type,
  }));
  const methods = methodNames(doc).map((n): Completion => ({ label: n, type: 'function' }));
  const keywords: Completion[] = JAVA_KEYWORDS.map((k) => ({ label: k, type: 'keyword' }));
  return { from, options: uniqueByLabel([...declared, ...methods, ...JAVA_SNIPPETS, ...keywords]) };
}

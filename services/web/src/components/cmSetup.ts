// CodeMirror 6 set-up for the answer editor: language, key bindings, indentation rules and colours.
// The indentation rules themselves live in ../indent and are pure; this file only wires them to the editor.

import { Annotation, Compartment, EditorState, Prec, Transaction, type Extension } from '@codemirror/state';
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers, type KeyBinding, type ViewUpdate } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore, redo } from '@codemirror/commands';
import {
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  indentService,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, completionStatus } from '@codemirror/autocomplete';
import { java } from '@codemirror/lang-java';
import { python } from '@codemirror/lang-python';
import { tags } from '@lezer/highlight';
import { enterEdit, formatDocument, pasteEdit, type Language } from '../indent';
import { createJavaState, javaLine } from '../indent/java';
import { completionFor } from '../complete';
import type { CodeAction } from '../shortcuts';
import { diagnosticsExtensions, indentGuideExtensions } from './cmExtras';

/** The completion extension for a language. Only the editor text is read; see ../complete. */
export function completionExtension(language: Language): Extension {
  return autocompletion({
    override: [
      (ctx) => {
        const r = completionFor(language, ctx.state.doc.toString(), ctx.pos, ctx.explicit);
        return r ? { from: r.from, options: r.options, validFor: /^[\w$]*$/ } : null;
      },
    ],
    activateOnTyping: true,
  });
}

export const INDENT_TEXT = '    ';

/** Marks a change made by the page (a new question or a reset), which must not be reported back as typing. */
export const External = Annotation.define<boolean>();

export interface Edit {
  doc: string;
  caret: number;
}

/** Replaces the document with `edit`, changing only the span that differs so the undo history stays small. */
export function applyEdit(view: EditorView, edit: Edit, external = false): void {
  const old = view.state.doc.toString();
  const next = edit.doc;
  const max = Math.min(old.length, next.length);
  let start = 0;
  while (start < max && old.charCodeAt(start) === next.charCodeAt(start)) start++;
  let tail = 0;
  while (tail < max - start && old.charCodeAt(old.length - 1 - tail) === next.charCodeAt(next.length - 1 - tail)) tail++;
  view.dispatch({
    changes: { from: start, to: old.length - tail, insert: next.slice(start, next.length - tail) },
    selection: { anchor: Math.min(edit.caret, next.length) },
    scrollIntoView: true,
    userEvent: external ? undefined : 'input',
    annotations: external ? [External.of(true), Transaction.addToHistory.of(false)] : [],
  });
}

// A value that is the starter text places the caret on its placeholder line, so typing replaces the placeholder.
const PLACEHOLDER = /(\/\/|#) your solution here/;

/** Where the caret goes after the page sets a new value: on the placeholder comment when there is one, else the end. */
export function initialSelection(doc: string): { anchor: number; head: number } {
  const match = PLACEHOLDER.exec(doc);
  if (!match) return { anchor: doc.length, head: doc.length };
  const from = match.index;
  const to = from + match[0].length;
  return { anchor: from, head: to };
}

const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--code-keyword)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--code-string)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--code-comment)', fontStyle: 'italic' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--code-number)' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--code-type)' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: 'var(--code-function)' },
  { tag: [tags.annotation, tags.meta], color: 'var(--code-meta)' },
  { tag: [tags.operator, tags.punctuation], color: 'var(--code-operator)' },
]);

const theme = EditorView.theme(
  {
    '&': { color: 'var(--text)', backgroundColor: 'var(--code-bg)', borderRadius: '8px', border: '1px solid var(--line)' },
    '&.cm-focused': { outline: '2px solid var(--accent)', outlineOffset: '-1px' },
    '.cm-scroller': { fontFamily: 'Consolas, "Cascadia Code", Menlo, monospace', lineHeight: '1.5', minHeight: '320px' },
    '.cm-content': { padding: '8px 0', caretColor: 'var(--text)' },
    '.cm-gutters': { backgroundColor: 'var(--code-bg)', color: 'var(--muted)', border: 'none', borderRight: '1px solid var(--line)' },
    '.cm-activeLine': { backgroundColor: 'var(--chip)' },
    '.cm-activeLineGutter': { backgroundColor: 'var(--chip)', color: 'var(--text)' },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--accent)', opacity: '0.35' },
    '.cm-matchingBracket': { backgroundColor: 'var(--chip)', color: 'var(--text)', outline: '1px solid var(--accent)' },
    '.cm-nonmatchingBracket': { color: 'var(--bad)' },
  },
  { dark: false },
);

// SQL is edited as plain text: no SQL language package is installed.
const languageSupport = (language: Language): Extension =>
  language === 'sql' ? [] : language === 'java' ? java() : python();

/** Java only: a closing brace typed at the start of a line moves to the indentation of its opening line. */
function javaIndentOnInput(language: Language): Extension {
  if (language !== 'java') return [];
  return indentService.of((ctx, pos) => {
    const line = ctx.state.doc.lineAt(pos);
    const prior = ctx.state.doc.sliceString(0, line.from).split('\n');
    prior.pop();
    const st = createJavaState();
    for (const l of prior) javaLine(st, l);
    return javaLine(st, line.text);
  });
}

export interface EditorOptions {
  language: Language;
  label: string;
  describedBy: string;
  onChange: (doc: string) => void;
  onMessage: (message: string) => void;
  /** Holds the completion extension, so it can be switched on and off without rebuilding the editor. */
  completion: Compartment;
  autocomplete: boolean;
  /** Called with the caret's 1-based line and column after each change of selection or text. */
  onCursor: (line: number, column: number) => void;
  /** Ctrl+Enter runs the samples and Ctrl+Shift+Enter submits, also while the cursor is in the editor. */
  onShortcut?: (action: CodeAction) => void;
}

export function codeEditorExtensions(opts: EditorOptions): Extension[] {
  const { language, onMessage } = opts;
  // Set by Escape and read by Tab: the next Tab after Escape leaves the editor for the next focusable control.
  const escapeArmed = { value: false };

  const keys: KeyBinding[] = [
    {
      key: 'Enter',
      run: (view) => {
        // With a completion list open, Enter accepts the highlighted item instead.
        if (completionStatus(view.state) === 'active') return false;
        const sel = view.state.selection.main;
        applyEdit(view, enterEdit(language, view.state.doc.toString(), sel.from, sel.to));
        return true;
      },
    },
    {
      key: 'Tab',
      run: (view) => {
        if (escapeArmed.value) {
          escapeArmed.value = false;
          return false;
        }
        if (completionStatus(view.state) === 'active') return acceptCompletion(view);
        if (view.state.selection.main.empty) {
          view.dispatch(view.state.replaceSelection(INDENT_TEXT));
          return true;
        }
        return indentMore(view);
      },
    },
    {
      key: 'Shift-Tab',
      run: (view) => {
        if (escapeArmed.value) {
          escapeArmed.value = false;
          return false;
        }
        return indentLess(view);
      },
    },
    {
      key: 'Escape',
      run: () => {
        escapeArmed.value = true;
        return false;
      },
    },
    // Run and submit. These replace the editor's own Ctrl+Enter (a blank line), as they do on the page.
    { key: 'Mod-Enter', run: () => { opts.onShortcut?.('run'); return true; }, preventDefault: true },
    { key: 'Mod-Shift-Enter', run: () => { opts.onShortcut?.('submit'); return true; }, preventDefault: true },
    // Windows keeps redo on Ctrl+Y; Ctrl+Shift+Z is the usual shortcut there too.
    { key: 'Mod-Shift-z', run: redo, preventDefault: true },
    {
      key: 'Mod-Shift-f',
      run: (view) => {
        formatInView(view, language, onMessage);
        return true;
      },
      preventDefault: true,
    },
  ];

  return [
    lineNumbers(),
    highlightActiveLine(),
    drawSelection(),
    history(),
    bracketMatching(),
    closeBrackets(),
    indentUnit.of(INDENT_TEXT),
    indentOnInput(),
    EditorState.languageData.of(() => [{ indentOnInput: /^\s*[)\]}]$/ }]),
    javaIndentOnInput(language),
    languageSupport(language),
    opts.completion.of(opts.autocomplete ? completionExtension(language) : []),
    indentGuideExtensions(),
    diagnosticsExtensions(),
    syntaxHighlighting(highlight),
    theme,
    Prec.highest(keymap.of(keys)),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
    EditorView.domEventHandlers({
      keydown(e) {
        // Any key other than Escape or Tab cancels the armed exit.
        if (e.key !== 'Escape' && e.key !== 'Tab' && e.key !== 'Shift') escapeArmed.value = false;
        return false;
      },
      paste(e, view) {
        const text = e.clipboardData?.getData('text/plain') ?? '';
        if (!text.includes('\n')) return false;
        e.preventDefault();
        const sel = view.state.selection.main;
        const normalised = text.replace(/\r\n?/g, '\n');
        applyEdit(view, pasteEdit(language, view.state.doc.toString(), sel.from, sel.to, normalised));
        return true;
      },
    }),
    EditorView.contentAttributes.of({ 'aria-label': opts.label, 'aria-describedby': opts.describedBy }),
    EditorView.updateListener.of((u: ViewUpdate) => {
      if (u.docChanged && !u.transactions.some((t) => t.annotation(External))) opts.onChange(u.state.doc.toString());
      if (u.docChanged || u.selectionSet) {
        const head = u.state.selection.main.head;
        const line = u.state.doc.lineAt(head);
        opts.onCursor(line.number, head - line.from + 1);
      }
    }),
  ];
}

/** Syntax colours and theme for code that is shown but not edited, such as a reference solution. */
export function readOnlyCodeExtensions(language: Language, label: string): Extension[] {
  return [
    EditorState.readOnly.of(true),
    EditorView.editable.of(false),
    languageSupport(language),
    syntaxHighlighting(highlight),
    theme,
    EditorView.contentAttributes.of({ 'aria-label': label }),
  ];
}

/** Formats the whole document and reports the outcome for screen readers. The caret stays on the same code. */
export function formatInView(view: EditorView, language: Language, onMessage: (message: string) => void): void {
  const doc = view.state.doc.toString();
  const r = formatDocument(language, doc, view.state.selection.main.head);
  if (!r.ok) {
    onMessage(`Could not format: ${r.error}`);
    return;
  }
  applyEdit(view, { doc: r.doc, caret: r.caret });
  onMessage(r.doc === doc ? 'Already formatted.' : 'Code formatted.');
}

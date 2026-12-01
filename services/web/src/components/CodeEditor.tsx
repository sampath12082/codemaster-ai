import { useEffect, useId, useRef, useState } from 'react';
import { EditorState, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Language } from '../indent';
import { External, codeEditorExtensions, formatInView, initialSelection } from './cmSetup';
import { diagnosticsField, setDiagnostics, type EditorDiagnostic } from './diagnostics';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  language: Language;
  /** Compile errors to underline. Lines and columns are the learner's own. */
  diagnostics?: EditorDiagnostic[];
}

// The CodeMirror editor. Loaded on demand by Editor.tsx, so the page's first paint does not wait for it.
// Typing reports changes through onChange; a new value from the page replaces the text without being
// reported back or added to the undo history.
export function CodeEditor({ value, onChange, label, language, diagnostics }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;
  const hintId = useId();
  const [message, setMessage] = useState('');

  // Built once per language and label. The initial value is the one present at that moment.
  useEffect(() => {
    if (!host.current) return;
    const created = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        selection: initialSelection(value),
        extensions: [
          ...codeEditorExtensions({
            language,
            label,
            describedBy: hintId,
            onChange: (doc) => latestOnChange.current(doc),
            onMessage: setMessage,
          }),
          diagnosticsField,
        ],
      }),
    });
    view.current = created;
    return () => {
      created.destroy();
      view.current = null;
    };
    // The value is read once here; later values are applied by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, label, hintId]);

  // Underlines follow the diagnostics the page passes in. Lines are the learner's, so they match the editor.
  useEffect(() => {
    view.current?.dispatch({ effects: setDiagnostics.of(diagnostics ?? []) });
  }, [diagnostics]);

  useEffect(() => {
    const v = view.current;
    if (!v || v.state.doc.toString() === value) return;
    v.dispatch({
      changes: { from: 0, to: v.state.doc.length, insert: value },
      selection: initialSelection(value),
      annotations: [External.of(true), Transaction.addToHistory.of(false)],
    });
  }, [value]);

  return (
    <div className="code-editor">
      <div className="code-toolbar">
        <button
          type="button"
          className="link"
          onClick={() => {
            if (view.current) formatInView(view.current, language, setMessage);
          }}
        >
          Format code
        </button>
        <span id={hintId} className="muted editor-hint">
          Ctrl+Shift+F formats. To leave the editor, press Escape, then Tab.
        </span>
      </div>
      <div ref={host} className="code-host" />
      <p role="status" aria-live="polite" className="visually-hidden">{message}</p>
    </div>
  );
}

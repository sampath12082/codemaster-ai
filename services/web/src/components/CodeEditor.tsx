import { useEffect, useId, useRef, useState } from 'react';
import { Compartment, EditorState, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Language } from '../indent';
import { External, codeEditorExtensions, completionExtension, formatInView, initialSelection } from './cmSetup';
import { setDiagnostics, type EditorDiagnostic } from './cmExtras';
import type { CodeAction } from '../shortcuts';
import { loadFontSize, nextFontSize, saveFontSize, type FontChange } from '../editorFont';
import '../workspace.css';

const AUTOCOMPLETE_KEY = 'codemaster.autocomplete';

// Autocomplete is on by default. The choice is remembered on this device; storage may be blocked.
export function loadAutocomplete(): boolean {
  try {
    return localStorage.getItem(AUTOCOMPLETE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function saveAutocomplete(on: boolean): void {
  try {
    localStorage.setItem(AUTOCOMPLETE_KEY, on ? 'on' : 'off');
  } catch {
    // The choice still applies to this visit.
  }
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  language: Language;
  /** Problems to underline in the code, for example compile errors. Each has a 1-based line and column. */
  diagnostics?: EditorDiagnostic[];
  /** Ctrl+Enter (run the samples) and Ctrl+Shift+Enter (submit), pressed while the cursor is in the editor. */
  onShortcut?: (action: CodeAction) => void;
}

// The CodeMirror editor. Loaded on demand by Editor.tsx, so the page's first paint does not wait for it.
// Typing reports changes through onChange; a new value from the page replaces the text without being
// reported back or added to the undo history.
export function CodeEditor({ value, onChange, label, language, diagnostics = [], onShortcut }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const completion = useRef<Compartment | null>(null);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;
  const latestShortcut = useRef(onShortcut);
  latestShortcut.current = onShortcut;
  const hintId = useId();
  const [message, setMessage] = useState('');
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [autocomplete, setAutocomplete] = useState(loadAutocomplete);
  const autocompleteNow = useRef(autocomplete);
  autocompleteNow.current = autocomplete;
  const [fontSize, setFontSize] = useState(loadFontSize);

  function changeFont(change: FontChange) {
    const next = nextFontSize(fontSize, change);
    saveFontSize(next);
    setFontSize(next);
  }

  // Built once per language and label. The initial value is the one present at that moment.
  useEffect(() => {
    if (!host.current) return;
    const compartment = new Compartment();
    completion.current = compartment;
    const created = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        selection: initialSelection(value),
        extensions: codeEditorExtensions({
          language,
          label,
          describedBy: hintId,
          onChange: (doc) => latestOnChange.current(doc),
          onMessage: setMessage,
          completion: compartment,
          autocomplete: autocompleteNow.current,
          onCursor: (line, column) => setCursor({ line, column }),
          onShortcut: (action) => latestShortcut.current?.(action),
        }),
      }),
    });
    view.current = created;
    return () => {
      created.destroy();
      view.current = null;
      completion.current = null;
    };
    // The value is read once here; later values are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, label, hintId]);

  useEffect(() => {
    const v = view.current;
    if (!v || v.state.doc.toString() === value) return;
    v.dispatch({
      changes: { from: 0, to: v.state.doc.length, insert: value },
      selection: initialSelection(value),
      annotations: [External.of(true), Transaction.addToHistory.of(false)],
    });
  }, [value]);

  useEffect(() => {
    const v = view.current;
    const c = completion.current;
    if (!v || !c) return;
    v.dispatch({ effects: c.reconfigure(autocomplete ? completionExtension(language) : []) });
  }, [autocomplete, language]);

  useEffect(() => {
    view.current?.dispatch({ effects: setDiagnostics.of(diagnostics) });
  }, [diagnostics]);

  function toggleAutocomplete(on: boolean) {
    saveAutocomplete(on);
    setAutocomplete(on);
  }

  return (
    <div className="code-editor" style={{ ['--editor-font-size' as string]: `${fontSize}px` }}>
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
        <div role="group" aria-label="Editor text size" className="font-controls">
          <button type="button" className="secondary compact" onClick={() => changeFont('smaller')} disabled={fontSize <= 12}>Smaller</button>
          <button type="button" className="secondary compact" onClick={() => changeFont('larger')} disabled={fontSize >= 20}>Larger</button>
          <button type="button" className="secondary compact" onClick={() => changeFont('reset')} disabled={fontSize === 14}>Reset size</button>
        </div>
        <span id={hintId} className="muted editor-hint">
          Ctrl+Enter runs the samples, Ctrl+Shift+Enter submits, Ctrl+Space suggests, Ctrl+Shift+F formats. To leave the editor, press Escape, then Tab.
        </span>
      </div>
      <div ref={host} className="code-host" />
      <div className="code-status" aria-label="Editor status">
        <span>Ln {cursor.line}, Col {cursor.column}</span>
        <span>Spaces: 4</span>
        <label className="code-status-toggle">
          <input type="checkbox" checked={autocomplete} onChange={(e) => toggleAutocomplete(e.target.checked)} />
          Autocomplete
        </label>
      </div>
      <p aria-live="polite" className="visually-hidden editor-announcement">{message}</p>
    </div>
  );
}

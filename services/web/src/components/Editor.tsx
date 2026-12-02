import { lazy, Suspense } from 'react';
import type { Language } from '../indent';
import type { EditorDiagnostic } from './cmExtras';
import type { CodeAction } from '../shortcuts';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  language: Language;
  /** Problems to underline in the code (for example compile errors), with a 1-based line and column. */
  diagnostics?: EditorDiagnostic[];
  /** Ctrl+Enter runs the samples and Ctrl+Shift+Enter submits, also from inside the editor. */
  onShortcut?: (action: CodeAction) => void;
}

// The CodeMirror chunk is loaded on first use. Until it arrives, a plain textarea with the same label and
// value is shown, so the answer can be typed straight away.
const CodeEditor = lazy(() => import('./CodeEditor').then((m) => ({ default: m.CodeEditor })));

/** Starts loading the CodeMirror chunk ahead of use (hover or focus on a card, or idle). Safe to call repeatedly. */
export function preloadEditor(): void {
  void import('./CodeEditor').catch(() => {
    // A failed preload is retried by the normal lazy load when a question opens.
  });
}

export function Editor(props: Props) {
  return (
    <Suspense
      fallback={
        <textarea
          className="plain-editor"
          aria-label={props.label}
          spellCheck={false}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
        />
      }
    >
      <CodeEditor {...props} />
    </Suspense>
  );
}

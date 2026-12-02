import { lazy, Suspense, useState, type SyntheticEvent } from 'react';
import { api, ApiError } from '../api';
import {
  REFERENCE_NOTE,
  REFERENCE_SUMMARY,
  referenceEditorLanguage,
  referenceErrorMessage,
  referenceLanguageName,
} from '../referenceSolution';
import type { ReferenceSolution as Solution } from '../types';

// The read-only highlighter is loaded when the section is first opened, with the rest of CodeMirror.
const ReadOnlyCode = lazy(() => import('./ReadOnlyCode').then((m) => ({ default: m.ReadOnlyCode })));

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; solution: Solution }
  | { kind: 'error'; message: string }
  // The server withholds this reference (it would reveal a hidden test): the section is hidden without a message.
  | { kind: 'withheld' };

/**
 * One possible answer to a coding question, collapsed. Nothing is fetched until the learner opens it. The server
 * refuses the request unless the learner has passed the question, and the page only offers this after a pass.
 */
export function ReferenceSolution({ questionId }: { questionId: string }) {
  const [state, setState] = useState<State>({ kind: 'idle' });

  function onToggle(e: SyntheticEvent<HTMLDetailsElement>) {
    // Opening loads once; a failed load is retried by opening it again.
    if (!e.currentTarget.open || (state.kind !== 'idle' && state.kind !== 'error')) return;
    setState({ kind: 'loading' });
    api.referenceSolution(questionId)
      .then((solution) => setState({ kind: 'ready', solution }))
      .catch((err: unknown) => {
        const failure = err instanceof ApiError ? { code: err.code } : null;
        if (failure?.code === 'NO_REFERENCE_SOLUTION') setState({ kind: 'withheld' });
        else setState({ kind: 'error', message: referenceErrorMessage(failure) });
      });
  }

  if (state.kind === 'withheld') return null;

  return (
    <details className="reference-solution" onToggle={onToggle}>
      <summary>{REFERENCE_SUMMARY}</summary>
      <p className="muted">{REFERENCE_NOTE}</p>
      {state.kind === 'loading' && <p className="muted" role="status">Loading the reference solution…</p>}
      {state.kind === 'error' && <p role="alert" className="error">{state.message}</p>}
      {state.kind === 'ready' && (
        <>
          <p className="muted">{referenceLanguageName(state.solution.language)}, read-only</p>
          <Suspense fallback={<pre className="reference-code"><code>{state.solution.code}</code></pre>}>
            <ReadOnlyCode
              code={state.solution.code}
              language={referenceEditorLanguage(state.solution.language)}
              label="Reference solution code"
            />
          </Suspense>
        </>
      )}
    </details>
  );
}

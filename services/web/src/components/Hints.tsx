import { useEffect, useState } from 'react';
import { api } from '../api';
import { hintLabel, hintPanel, loadShown, revealNext, saveShown, type HintState } from '../hints';
import '../workspace.css';

/**
 * "Need a hint?" for one question. The server releases hints one at a time, and the page reveals the released
 * ones one press at a time. Nothing appears for a question without hints. The shown count is kept for this tab.
 */
export function Hints({ questionId }: { questionId: string }) {
  const [state, setState] = useState<HintState | null>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState(null);
    setShown(0);
    api.hints(questionId)
      .then((s) => {
        if (cancelled) return;
        setState(s);
        setShown(loadShown(questionId, s.released));
      })
      // Hints are an extra: if they cannot be loaded the question works without them.
      .catch(() => {});
    return () => { cancelled = true; };
  }, [questionId]);

  if (!state || state.totalHints === 0) return null;

  const panel = hintPanel(state, shown);
  const allShown = shown >= state.totalHints;

  function reveal() {
    if (!state || !panel.canReveal) return;
    const next = revealNext(shown, state.released);
    setShown(next);
    saveShown(questionId, next);
  }

  const buttonLabel = shown === 0 ? 'Need a hint?' : 'Show next hint';

  return (
    <section className="hints" aria-label="Hints">
      <div className="hints-head">
        <button
          type="button"
          className="secondary"
          onClick={reveal}
          aria-disabled={!panel.canReveal || undefined}
          aria-describedby="hints-status"
        >
          {buttonLabel}
        </button>
        <span id="hints-status" className="muted hints-status">
          {allShown
            ? `All ${state.totalHints} hints shown.`
            : panel.canReveal
              ? `${hintLabel(shown + 1, state.totalHints)} is ready.`
              : panel.moreLocked
                ? 'The next hint opens after another attempt that does not pass.'
                : state.released === 0
                  ? 'Hints open after an attempt that does not pass.'
                  : ''}
        </span>
      </div>
      <div aria-live="polite" className="hints-list">
        {panel.visible.map((hint) => (
          <div key={hint.label} className="hint">
            <strong>{hint.label}</strong>
            <p>{hint.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

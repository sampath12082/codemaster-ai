import { useState } from 'react';
import { api } from '../api';
import { VERDICT_LABEL } from '../quiz';
import type { SelfVerdict, WrittenSubmitted } from '../types';

const VERDICTS: SelfVerdict[] = ['MET', 'PARTLY_MET', 'NOT_MET'];

/**
 * A written answer: the learner types an answer, saves it, and only then sees the model answer. Then they
 * record a self-assessment. Nothing is graded by the server beyond saving the text and the verdict.
 */
export function WrittenAnswer({ questionId, onReviewed }: { questionId: string; onReviewed?: (verdict: SelfVerdict) => void }) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<WrittenSubmitted | null>(null);
  const [verdict, setVerdict] = useState<SelfVerdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      setSaved(await api.submitWritten(questionId, text));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function review(v: SelfVerdict) {
    if (!saved) return;
    setBusy(true);
    setError(null);
    try {
      await api.selfReview(saved.answerId, v);
      setVerdict(v);
      onReviewed?.(v);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="written">
      <label className="written-answer">
        Your answer
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={saved !== null || busy}
          rows={10}
          spellCheck={false}
        />
      </label>
      {!saved && (
        <div className="actions">
          <button type="button" onClick={save} disabled={busy || text.trim() === ''}>
            {busy ? 'Saving…' : 'Save my answer'}
          </button>
        </div>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      {saved && (
        <div className="model-answer">
          <h3>Model answer</h3>
          <pre className="example">{saved.modelAnswer}</pre>
          {verdict ? (
            <p role="status">Recorded: {VERDICT_LABEL[verdict]}.</p>
          ) : (
            <>
              <p className="muted">How did your answer compare with the model answer?</p>
              <div className="actions verdicts">
                {VERDICTS.map((v) => (
                  <button key={v} type="button" className="link" onClick={() => review(v)} disabled={busy}>
                    {VERDICT_LABEL[v]}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

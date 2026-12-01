import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { Editor } from '../components/Editor';
import { techLabel } from '../components/QuestionCard';
import { PracticeTimer } from '../components/PracticeTimer';
import { starterCode } from '../interview';
import type { Question, SubmissionResult } from '../types';

export function Problem({ id }: { id: string }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setQuestion(null);
    setResult(null);
    attempted.current = false;
    api.question(id).then((q) => {
      if (cancelled) return;
      setQuestion(q);
      setCode(starterCode(q));
    }).catch((err) => !cancelled && setError((err as Error).message));
    return () => { cancelled = true; };
  }, [id]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      // The server records the attempt on first submit; start it once per page load, as the older UI did.
      if (!attempted.current) {
        attempted.current = true;
        await api.startAttempt(id);
      }
      setResult(await api.submit(id, code));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !question) return <p role="alert" className="error">{error}</p>;
  if (!question) return <p>Loading question…</p>;

  return (
    <div className="problem">
      <section className="statement">
        <a href="#/library" className="back">← All questions</a>
        <div className="card-top">
          <span className="tech">{techLabel(question.technology)}</span>
          <span className={`pill ${question.difficulty.toLowerCase()}`}>{question.difficulty.toLowerCase()}</span>
          {question.versions.length > 0 && <span className="chip">{question.versions.join(', ')}</span>}
          <span className="time-limit">Time limit {question.timeLimitMinutes} min</span>
        </div>
        <h1>{question.title}</h1>
        <PracticeTimer key={question.id} targetMinutes={question.timeLimitMinutes} />
        <p>{question.statement}</p>
        {question.constraints.length > 0 && (
          <>
            <h3>Constraints</h3>
            <ul>{question.constraints.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
          </>
        )}
        <h3>Examples</h3>
        {question.examples.map((ex, i) => (
          <pre className="example" key={i}>
            <strong>Input</strong> {ex.input}{'\n'}
            <strong>Output</strong> {ex.output}
            {ex.explanation && `\nExplanation: ${ex.explanation}`}
          </pre>
        ))}
        <div className="chips">{question.skills.map((s) => <span className="chip" key={s}>{s}</span>)}</div>
      </section>

      <section className="workspace">
        <div className="signature"><code>{question.signature}</code></div>
        <Editor label="Solution code" value={code} onChange={setCode} />
        <div className="actions">
          <button type="button" onClick={submit} disabled={busy}>{busy ? 'Running…' : 'Run tests'}</button>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        {result && <ResultPanel result={result} />}
      </section>
    </div>
  );
}

function ResultPanel({ result }: { result: SubmissionResult }) {
  const total = result.passed + result.failed;
  return (
    <div className={`result ${result.passedAll ? 'ok' : 'bad'}`} role="status">
      <strong>{result.passedAll ? 'All tests passed' : result.status}</strong>
      <span>{result.passed} of {total} passed{result.failed > 0 ? `, ${result.failed} failed` : ''}</span>
      {result.compileMessages.length > 0 && (
        <pre>{result.compileMessages.join('\n')}</pre>
      )}
    </div>
  );
}

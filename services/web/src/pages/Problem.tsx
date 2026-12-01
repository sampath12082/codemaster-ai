import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { Editor } from '../components/Editor';
import { techLabel } from '../components/QuestionCard';
import { PracticeTimer } from '../components/PracticeTimer';
import { StatusBadge } from '../components/StatusBadge';
import { statusOf, type Status } from '../progress';
import { starterCode } from '../interview';
import { loadDraft, loadFilters, neighbours, questionHref, saveDraft, type Neighbours } from '../navigation';
import type { Question, SubmissionResult } from '../types';

export function Problem({ id }: { id: string }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempted = useRef(false);
  const [around, setAround] = useState<Neighbours | null>(null);
  const [status, setStatus] = useState<Status>('todo');

  useEffect(() => {
    let cancelled = false;
    setQuestion(null);
    setResult(null);
    attempted.current = false;
    api.question(id).then((q) => {
      if (cancelled) return;
      setQuestion(q);
      setCode(loadDraft(q.id) ?? starterCode(q));
    }).catch((err) => !cancelled && setError((err as Error).message));
    // Navigation is an extra: if the list cannot be loaded, the question still works without it.
    Promise.all([api.questions(), api.progress().then((d) => d.questions ?? {}).catch(() => ({}))])
      .then(([list, progress]) => {
        if (cancelled) return;
        setAround(neighbours(list, loadFilters(), id, progress));
        // A submission made while this was loading is newer than what was fetched.
        setStatus((now) => (now === 'todo' ? statusOf(progress, id) : now));
      })
      .catch(() => {});
    window.scrollTo(0, 0);
    return () => { cancelled = true; };
  }, [id]);

  function edit(next: string) {
    setCode(next);
    if (question) saveDraft(question.id, next, starterCode(question));
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      // The server records the attempt on first submit; start it once per page load, as the older UI did.
      if (!attempted.current) {
        attempted.current = true;
        await api.startAttempt(id);
      }
      const graded = await api.submit(id, code);
      setResult(graded);
      // Solved stays solved, whatever a later attempt does.
      setStatus((now) => (graded.passedAll || now === 'solved' ? 'solved' : 'attempted'));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !question) {
    return (
      <>
        <a href="#/library" className="back">← All questions</a>
        <p role="alert" className="error">{error}</p>
      </>
    );
  }
  if (!question) return <p>Loading question…</p>;

  return (
    <div className="problem">
      <QuestionPager around={around} />
      <section className="statement">
        <div className="card-top">
          <span className="tech">{techLabel(question.technology)}</span>
          <span className={`pill ${question.difficulty.toLowerCase()}`}>{question.difficulty.toLowerCase()}</span>
          {question.versions.length > 0 && <span className="chip">{question.versions.join(', ')}</span>}
          <span className="time-limit">Time limit {question.timeLimitMinutes} min</span>
          <StatusBadge status={status} />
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
        {question.signature
          ? <div className="signature"><code>{question.signature}</code></div>
          : <p className="muted">Write the whole Java file, with its package line. Your code runs against the requests in the statement.</p>}
        <Editor label={question.signature ? 'Solution code' : 'Full Java file'} value={code} onChange={edit} />
        <div className="actions">
          {code !== starterCode(question) && (
            <button type="button" className="link" onClick={() => edit(starterCode(question))} disabled={busy}>Reset code</button>
          )}
          <button type="button" onClick={submit} disabled={busy}>{busy ? 'Running…' : 'Run tests'}</button>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        {result && <ResultPanel result={result} />}
        {result && around?.next && (
          <div className="actions">
            <a className={result.passedAll ? 'button' : 'skip'} href={questionHref(around.next)}>
              {result.passedAll ? 'Next question →' : 'Skip to next question'}
            </a>
          </div>
        )}
      </section>
    </div>
  );
}

function QuestionPager({ around }: { around: Neighbours | null }) {
  return (
    <nav className="pager" aria-label="Question navigation">
      <a href="#/library" className="back">← All questions</a>
      {around && around.position > 0 && (
        <div className="pager-steps">
          <PagerLink id={around.previous}>‹ Previous</PagerLink>
          <span>{around.position} of {around.total}{around.filtered ? ' filtered' : ''}</span>
          <PagerLink id={around.next}>Next ›</PagerLink>
        </div>
      )}
    </nav>
  );
}

function PagerLink({ id, children }: { id: string | null; children: string }) {
  if (!id) return <span className="pager-link" aria-disabled="true">{children}</span>;
  return <a className="pager-link" href={questionHref(id)}>{children}</a>;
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

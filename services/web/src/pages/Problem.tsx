import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { Editor } from '../components/Editor';
import { techLabel } from '../components/QuestionCard';
import { PracticeTimer } from '../components/PracticeTimer';
import { QuizForm, QuizOutcome } from '../components/Quiz';
import { WrittenAnswer } from '../components/WrittenAnswer';
import { starterCode } from '../interview';
import { loadDraft, loadFilters, neighbours, questionHref, saveDraft, type Neighbours } from '../navigation';
import { emptyAnswer, isAnswered, isCode, isWritten, quizTypeOf } from '../quiz';
import type { Question, QuizAnswer, QuizResult, SubmissionResult } from '../types';

export function Problem({ id }: { id: string }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [quizAnswer, setQuizAnswer] = useState<QuizAnswer | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempted = useRef(false);
  const [around, setAround] = useState<Neighbours | null>(null);

  useEffect(() => {
    let cancelled = false;
    setQuestion(null);
    setResult(null);
    setQuizAnswer(null);
    setQuizResult(null);
    setReviewed(false);
    attempted.current = false;
    api.question(id).then((q) => {
      if (cancelled) return;
      setQuestion(q);
      // Only code questions have an editor, so only they have a draft and a starter.
      setCode(isCode(q) ? (loadDraft(q.id) ?? starterCode(q)) : '');
      const quiz = quizTypeOf(q);
      if (quiz) setQuizAnswer(emptyAnswer(quiz));
    }).catch((err) => !cancelled && setError((err as Error).message));
    // Navigation is an extra: if the list cannot be loaded, the question still works without it.
    api.questions().then((list) => !cancelled && setAround(neighbours(list, loadFilters(), id))).catch(() => {});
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
      setResult(await api.submit(id, code));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitQuiz() {
    if (!question || quizAnswer === null) return;
    setBusy(true);
    setError(null);
    try {
      if (!attempted.current) {
        attempted.current = true;
        await api.startAttempt(id);
      }
      setQuizResult(await api.submitQuiz(id, quizAnswer));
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

  const quiz = quizTypeOf(question);
  const answered = quiz !== null && quizAnswer !== null && isAnswered(quiz, quizAnswer);

  return (
    <div className="problem">
      <QuestionPager around={around} />
      <section className="statement">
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
        {question.examples.length > 0 && (
          <>
            <h3>Examples</h3>
            {question.examples.map((ex, i) => (
              <pre className="example" key={i}>
                <strong>Input</strong> {ex.input}{'\n'}
                <strong>Output</strong> {ex.output}
                {ex.explanation && `\nExplanation: ${ex.explanation}`}
              </pre>
            ))}
          </>
        )}
        <div className="chips">{question.skills.map((s) => <span className="chip" key={s}>{s}</span>)}</div>
      </section>

      {isCode(question) && (
        <section className="workspace">
          <div className="signature"><code>{question.signature}</code></div>
          <Editor label="Solution code" value={code} onChange={edit} />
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
      )}

      {quiz && (
        <section className="workspace">
          {/* Once submitted, the answer is locked: the outcome is the result, and each submission is recorded. */}
          <QuizForm
            question={question}
            value={quizAnswer}
            onChange={setQuizAnswer}
            disabled={busy || quizResult !== null}
          />
          {quizResult === null && (
            <div className="actions">
              <button type="button" onClick={submitQuiz} disabled={busy || !answered}>
                {busy ? 'Submitting…' : 'Submit answer'}
              </button>
            </div>
          )}
          {error && <p role="alert" className="error">{error}</p>}
          {quizResult && <QuizOutcome result={quizResult} />}
          {quizResult && around?.next && (
            <div className="actions">
              <a className={quizResult.correct ? 'button' : 'skip'} href={questionHref(around.next)}>
                {quizResult.correct ? 'Next question →' : 'Skip to next question'}
              </a>
            </div>
          )}
        </section>
      )}

      {isWritten(question) && (
        <section className="workspace">
          <WrittenAnswer questionId={question.id} onReviewed={() => setReviewed(true)} />
          {reviewed && around?.next && (
            <div className="actions">
              <a className="button" href={questionHref(around.next)}>Next question →</a>
            </div>
          )}
        </section>
      )}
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

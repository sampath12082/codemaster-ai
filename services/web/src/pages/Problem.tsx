import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { Editor } from '../components/Editor';
import { techLabel } from '../components/QuestionCard';
import { PracticeTimer } from '../components/PracticeTimer';
import { QuizForm, QuizOutcome } from '../components/Quiz';
import { StatusBadge } from '../components/StatusBadge';
import { WrittenAnswer } from '../components/WrittenAnswer';
import { TestResults } from '../components/TestResults';
import { ReferenceSolution } from '../components/ReferenceSolution';
import { offersReferenceSolution } from '../referenceSolution';
import { Statement } from '../components/Statement';
import { SplitPanes } from '../components/SplitPanes';
import { QuestionSidebar, type SideItem } from '../components/QuestionSidebar';
import { friendlyError } from '../testResults';
import { STATUS_LABEL, statusOf, type ProgressMap, type Status } from '../progress';
import { starterCode } from '../interview';
import { languageFor } from '../indent';
import { loadDraft, loadFilters, neighbours, questionHref, saveDraft, type Neighbours } from '../navigation';
import { cancelPrefetches, prefetchQuestion, takePrefetched } from '../prefetch';
import { useSummaries } from '../useSummaries';
import { emptyAnswer, isAnswered, isCode, isWritten, quizTypeOf } from '../quiz';
import { filterQuestions } from '../filter';
import { loadSidebarOpen, saveSidebarOpen } from '../layoutPrefs';
import type { Question, QuizAnswer, QuizResult, SelfVerdict, SubmissionResult } from '../types';

// The route is the question id, so the one worth keeping when the page closes is the one the hash now names.
function questionIdInHash(): string | undefined {
  const path = window.location.hash.replace(/^#/, '');
  return path.startsWith('/q/') ? decodeURIComponent(path.slice(3)) : undefined;
}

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
  const [status, setStatus] = useState<Status>('todo');
  // The light list (no statements) is all the navigation needs. Its copy from the last visit shows at once.
  const { questions: list } = useSummaries();
  const [progress, setProgress] = useState<ProgressMap>({});
  const around = useMemo<Neighbours | null>(
    () => (list ? neighbours(list, loadFilters(), id, progress) : null),
    [list, id, progress],
  );
  const [sidebarOpen, setSidebarOpen] = useState(() => loadSidebarOpen());

  useEffect(() => {
    let cancelled = false;
    setQuestion(null);
    setResult(null);
    setQuizAnswer(null);
    setQuizResult(null);
    setReviewed(false);
    attempted.current = false;
    // The question may already be on its way from the previous page (the learner pressed next).
    const prefetched = takePrefetched(id);
    const load = prefetched ? prefetched.then((q) => q ?? api.question(id)) : api.question(id);
    load.then((q) => {
      if (cancelled) return;
      setQuestion(q);
      // Only code questions have an editor, so only they have a draft and a starter.
      setCode(isCode(q) ? (loadDraft(q.id) ?? starterCode(q)) : '');
      const quiz = quizTypeOf(q);
      if (quiz) setQuizAnswer(emptyAnswer(quiz));
    }).catch((err) => !cancelled && setError((err as Error).message));
    // Completion marks are an extra: if they cannot be loaded, the question still works without them.
    api.progress().then((d) => d.questions ?? {}).catch(() => ({})).then((loaded) => {
      if (cancelled) return;
      setProgress(loaded);
      // A submission made while this was loading is newer than what was fetched.
      setStatus((now) => (now === 'todo' ? statusOf(loaded, id) : now));
    });
    window.scrollTo(0, 0);
    return () => { cancelled = true; };
  }, [id]);

  // The next question in the list is fetched while this one is worked on. Leaving the page cancels that unless
  // the learner is moving to it.
  useEffect(() => {
    if (around?.next) prefetchQuestion(around.next);
  }, [around?.next]);
  useEffect(() => () => cancelPrefetches(questionIdInHash()), []);

  function edit(next: string) {
    setCode(next);
    if (question) saveDraft(question.id, next, starterCode(question));
  }

  // Solved stays solved, whatever a later attempt does.
  function recordOutcome(passed: boolean) {
    setStatus((now) => (passed || now === 'solved' ? 'solved' : 'attempted'));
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
      recordOutcome(graded.passedAll);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  // Sample runs show the visible cases only. They record no attempt and no progress.
  async function runSamples() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.runSamples(id, code));
    } catch (err) {
      setError(friendlyError(err));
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
      const graded = await api.submitQuiz(id, quizAnswer);
      setQuizResult(graded);
      recordOutcome(graded.correct);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // The last run's compile errors, underlined in the editor. Positions are the learner's lines.
  const diagnostics = useMemo(
    () => (result?.status === 'COMPILE_ERROR' ? result.diagnostics ?? [] : []),
    [result],
  );

  // The library's filtered list when this question is in it, otherwise the whole list. The current question's
  // status is the live one, so it changes as soon as a submission is graded.
  const sideItems = useMemo<SideItem[]>(() => {
    if (!list) return [];
    const filtered = filterQuestions(list, loadFilters(), progress);
    const shown = filtered.some((q) => q.id === id) ? filtered : list;
    return shown.map((q): SideItem => {
      const st = q.id === id ? status : statusOf(progress, q.id);
      return {
        id: q.id,
        title: q.title,
        label: STATUS_LABEL[st],
        state: st === 'solved' ? 'done' : st === 'attempted' ? 'partial' : 'todo',
        current: q.id === id,
        href: questionHref(q.id),
      };
    });
  }, [list, progress, id, status]);

  function toggleSidebar() {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    saveSidebarOpen(next);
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

  const statementPane = (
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
      <Statement question={question} />
      <div className="chips">{question.skills.map((s) => <span className="chip" key={s}>{s}</span>)}</div>
    </section>
  );

  const answerPane = (
    <>
      {isCode(question) && (
        <section className="workspace">
          {question.signature
            ? <p className="muted">Write the body of the method below. Its signature and parameters are in the statement.</p>
            : <p className="muted">Write the whole Java file, with its package line. Your code runs against the requests in the statement.</p>}
          <Editor label={question.signature ? 'Solution code' : 'Full Java file'} value={code} onChange={edit} language={languageFor(question.technology)} diagnostics={diagnostics} />
          <div className="actions">
            {code !== starterCode(question) && (
              <button type="button" className="link" onClick={() => edit(starterCode(question))} disabled={busy}>Reset code</button>
            )}
            <button type="button" onClick={submit} disabled={busy}>{busy ? 'Running…' : 'Run tests'}</button>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
          <TestResults questionId={id} code={code} result={result} busy={busy} onRun={runSamples} />
          {/* Solved means a graded submission passed, so sample runs never unlock it. The server checks the same. */}
          {offersReferenceSolution(question, status === 'solved') && (
            <ReferenceSolution questionId={question.id} />
          )}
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
          <WrittenAnswer
            questionId={question.id}
            onReviewed={(verdict: SelfVerdict) => {
              recordOutcome(verdict === 'MET');
              setReviewed(true);
            }}
          />
          {reviewed && around?.next && (
            <div className="actions">
              <a className="button" href={questionHref(around.next)}>Next question →</a>
            </div>
          )}
        </section>
      )}
    </>
  );

  return (
    <div className={`problem-page${sidebarOpen ? '' : ' side-closed'}`}>
      {list && <QuestionSidebar items={sideItems} open={sidebarOpen} onToggle={toggleSidebar} heading="Questions" />}
      <div className="problem-main">
        <QuestionPager around={around} />
        <SplitPanes label="statement and answer" left={statementPane} right={answerPane} />
      </div>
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

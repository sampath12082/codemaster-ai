import { useEffect, useMemo, useRef, useState } from 'react';
import { api, signedInEmail } from '../api';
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
import { Hints } from '../components/Hints';
import { NoteBox } from '../components/NoteBox';
import { isBookmarked, noteOf } from '../saved';
import { useSaved } from '../useSaved';
import { reviewResult, todayKey } from '../review';
import { logSubmission } from '../activity';
import { Modal } from '../components/Modal';
import { ShortcutsButton } from '../components/ShortcutsDialog';
import { friendlyError } from '../testResults';
import { STATUS_LABEL, statusOf, type ProgressMap, type Status } from '../progress';
import { starterCode } from '../interview';
import { languageFor } from '../indent';
import { copy } from '../copy';
import { loadDraft, loadFilters, neighbours, neighboursInList, questionHref, saveDraft, type Neighbours } from '../navigation';
import { findTrack, indexById, loadTracks, trackHref, trackQuestions, type Track } from '../tracks';
import { cancelPrefetches, prefetchQuestion, takePrefetched } from '../prefetch';
import { useSummaries } from '../useSummaries';
import { emptyAnswer, isAnswered, isCode, isWritten, quizTypeOf } from '../quiz';
import { filterQuestions } from '../filter';
import { loadSidebarOpen, saveSidebarOpen } from '../layoutPrefs';
import { codeAction, type CodeAction } from '../shortcuts';
import { loadFlaggedOnly, loadFlags, saveFlaggedOnly, saveFlags, toggleFlag } from '../flags';
import type { Question, QuizAnswer, QuizResult, SelfVerdict, SubmissionResult } from '../types';
import '../workspace.css';

const SUBMIT_KEYS = 'Control+Shift+Enter Meta+Shift+Enter';

// The route is the question id, so the one worth keeping when the page closes is the one the hash now names.
function questionIdInHash(): string | undefined {
  const path = window.location.hash.replace(/^#/, '');
  return path.startsWith('/q/') ? decodeURIComponent(path.slice(3)) : undefined;
}

export function Problem({ id, trackId = null }: { id: string; trackId?: string | null }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [quizAnswer, setQuizAnswer] = useState<QuizAnswer | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempted = useRef(false);
  // Set while a run or a submission is in flight, so a shortcut cannot start a second one.
  const running = useRef(false);
  const [status, setStatus] = useState<Status>('todo');
  // The light list (no statements) is all the navigation needs. Its copy from the last visit shows at once.
  const { questions: list } = useSummaries();
  const [progress, setProgress] = useState<ProgressMap>({});
  // A question opened from a track keeps that track's order in the sidebar and the pager. Without a track, or when
  // the question is not in it, the library filters decide, as before.
  const [tracks, setTracks] = useState<Track[] | null>(null);
  useEffect(() => {
    if (!trackId) return;
    let live = true;
    loadTracks().then((t) => live && setTracks(t)).catch(() => {});
    return () => {
      live = false;
    };
  }, [trackId]);
  const track = useMemo(() => {
    const found = tracks && findTrack(tracks, trackId);
    if (!found || !list) return null;
    const items = trackQuestions(found, indexById(list));
    return items.some((q) => q.id === id) ? { title: found.title, items } : null;
  }, [tracks, trackId, list, id]);
  const around = useMemo<Neighbours | null>(
    () => (track ? neighboursInList(track.items, id) : list ? neighbours(list, loadFilters(), id, progress) : null),
    [track, list, id, progress],
  );
  const nextTitle = useMemo(() => (around?.next && list ? list.find((q) => q.id === around.next)?.title ?? null : null), [around?.next, list]);
  const [sidebarOpen, setSidebarOpen] = useState(() => loadSidebarOpen());
  const learner = signedInEmail();
  const [flags, setFlags] = useState<Set<string>>(() => loadFlags(learner));
  const [flaggedOnly, setFlaggedOnly] = useState(() => loadFlaggedOnly());
  const [confirmReset, setConfirmReset] = useState(false);
  const marks = useSaved();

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
    // The review schedule on this device: a miss joins it, a pass on the day it is due moves it on.
    reviewResult(learner, id, passed);
    logSubmission(learner, todayKey());
    setStatus((now) => (passed || now === 'solved' ? 'solved' : 'attempted'));
  }

  async function submit() {
    if (running.current) return;
    running.current = true;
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
      running.current = false;
      setBusy(false);
    }
  }

  // Sample runs show the visible cases only. They record no attempt and no progress.
  async function runSamples() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      setResult(await api.runSamples(id, code));
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function submitQuiz() {
    if (!question || quizAnswer === null || running.current) return;
    running.current = true;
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
      running.current = false;
      setBusy(false);
    }
  }

  // Ctrl+Enter runs the samples and Ctrl+Shift+Enter submits, for coding questions only. Returns whether it acted.
  function codeShortcut(action: CodeAction): boolean {
    if (!question || !isCode(question) || running.current) return false;
    if (action === 'run') void runSamples();
    else void submit();
    return true;
  }
  // The keys are read through a ref, so the handlers below always see this render's question and code.
  const shortcutNow = useRef(codeShortcut);
  shortcutNow.current = codeShortcut;

  // Shortcuts while the focus is on the page. Inside the code editor, the editor's own keys handle them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = codeAction(e);
      if (!action) return;
      if (e.target instanceof Element && e.target.closest('.cm-editor')) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (shortcutNow.current(action)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function toggleFlagged() {
    const next = toggleFlag(flags, id);
    setFlags(next);
    saveFlags(learner, next);
  }

  function toggleFlaggedOnly() {
    const next = !flaggedOnly;
    setFlaggedOnly(next);
    saveFlaggedOnly(next);
  }

  // The last run's compile errors, underlined in the editor. Positions are the learner's lines.
  const diagnostics = useMemo(
    () => (result?.status === 'COMPILE_ERROR' ? result.diagnostics ?? [] : []),
    [result],
  );

  // The library's filtered list when this question is in it, otherwise the whole list. The current question's
  // status is the live one, so it changes as soon as a submission is graded. "Show only flagged" narrows it.
  const sideItems = useMemo<SideItem[]>(() => {
    if (!list) return [];
    const filtered = track ? track.items : filterQuestions(list, loadFilters(), progress);
    const base = filtered.some((q) => q.id === id) ? filtered : list;
    const shown = flaggedOnly ? base.filter((q) => flags.has(q.id)) : base;
    return shown.map((q): SideItem => {
      const st = q.id === id ? status : statusOf(progress, q.id);
      return {
        id: q.id,
        title: q.title,
        label: STATUS_LABEL[st],
        state: st === 'solved' ? 'done' : st === 'attempted' ? 'partial' : 'todo',
        current: q.id === id,
        flagged: flags.has(q.id),
        href: questionHref(q.id, track ? trackId : null),
      };
    });
  }, [list, track, progress, id, status, flags, flaggedOnly]);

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
  const flagged = flags.has(question.id);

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
      <div className="flag-row">
        <button type="button" className="secondary flag-toggle" aria-pressed={flagged} onClick={toggleFlagged}>
          <span aria-hidden="true">⚑</span> Flag for review
        </button>
        <button
          type="button"
          className="secondary flag-toggle"
          aria-pressed={isBookmarked(marks.saved, question.id)}
          onClick={() => marks.toggle(question.id)}
        >
          <span aria-hidden="true">{isBookmarked(marks.saved, question.id) ? '★' : '☆'}</span> Save for later
        </button>
      </div>
      <PracticeTimer key={question.id} targetMinutes={question.timeLimitMinutes} />
      <Statement question={question} />
      <Hints questionId={question.id} />
      <NoteBox key={question.id} initial={noteOf(marks.saved, question.id)} onSave={(text) => marks.saveNote(question.id, text)} />
      <div className="chips">{question.skills.map((s) => <span className="chip" key={s}>{s}</span>)}</div>
    </section>
  );

  const answerPane = (
    <>
      {isCode(question) && (
        <section className="workspace">
          {question.technology === 'SQL_SERVER'
            ? <p className="muted">Write a T-SQL query. It runs on SQL Server against the tables in the statement.</p>
            : question.signature
              ? <p className="muted">Write the body of the method below. Its signature and parameters are in the statement.</p>
              : <p className="muted">Write the whole Java file, with its package line. Your code runs against the requests in the statement.</p>}
          <Editor
            label={question.technology === 'SQL_SERVER' ? 'SQL query' : question.signature ? 'Solution code' : 'Full Java file'}
            value={code}
            onChange={edit}
            language={languageFor(question.technology)}
            diagnostics={diagnostics}
            onShortcut={(action) => shortcutNow.current(action)}
          />
          <div className="actions">
            {code !== starterCode(question) && (
              <button type="button" className="link" onClick={() => setConfirmReset(true)} disabled={busy}>Reset to starter code</button>
            )}
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              title="Ctrl+Shift+Enter (Cmd+Shift+Enter on a Mac)"
              aria-keyshortcuts={SUBMIT_KEYS}
            >
              {busy ? 'Running…' : 'Run tests'}
            </button>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
          <TestResults
            questionId={id}
            code={code}
            result={result}
            busy={busy}
            onRun={runSamples}
            customInput={question.technology !== 'SQL_SERVER'}
          />
          {/* Solved means a graded submission passed, so sample runs never unlock it. The server checks the same. */}
          {offersReferenceSolution(question, status === 'solved') && (
            <ReferenceSolution questionId={question.id} />
          )}
          {result && result.passedAll && (
            <p role="status" className="solve-note">{nextTitle ? copy.solve.solvedNext(nextTitle) : copy.solve.solved}</p>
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
            onSubmit={submitQuiz}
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
          {quizResult && quizResult.correct && (
            <p role="status" className="solve-note">{nextTitle ? copy.solve.solvedNext(nextTitle) : copy.solve.solved}</p>
          )}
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
      {list && (
        <QuestionSidebar
          items={sideItems}
          open={sidebarOpen}
          onToggle={toggleSidebar}
          heading={track ? track.title : 'Questions'}
          flaggedOnly={flaggedOnly}
          onToggleFlaggedOnly={toggleFlaggedOnly}
        />
      )}
      <div className="problem-main">
        <div className="pager-row">
          <QuestionPager around={around} trackId={track ? trackId : null} trackTitle={track?.title ?? null} />
          <ShortcutsButton />
        </div>
        <SplitPanes label="statement and answer" left={statementPane} right={answerPane} />
      </div>

      {isCode(question) && (
        <div className="run-bar" role="group" aria-label="Run and submit">
          <button type="button" className="secondary" onClick={() => shortcutNow.current('run')} disabled={busy} aria-keyshortcuts="Control+Enter Meta+Enter">
            Run samples
          </button>
          <button type="button" onClick={() => shortcutNow.current('submit')} disabled={busy} aria-keyshortcuts={SUBMIT_KEYS}>
            Submit
          </button>
        </div>
      )}

      {confirmReset && isCode(question) && (
        <Modal
          role="alertdialog"
          title="Reset to starter code?"
          describedBy="reset-explain"
          onClose={() => setConfirmReset(false)}
        >
          <p id="reset-explain" className="modal-note">
            Your code will be replaced with the starter code, and the draft saved for this question in this tab will be cleared.
          </p>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setConfirmReset(false)}>Keep my code</button>
            <button
              type="button"
              onClick={() => {
                edit(starterCode(question));
                setConfirmReset(false);
              }}
            >
              Reset to starter code
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function QuestionPager({ around, trackId, trackTitle }: { around: Neighbours | null; trackId: string | null; trackTitle: string | null }) {
  return (
    <nav className="pager" aria-label="Question navigation">
      {trackId ? (
        <a href={trackHref(trackId)} className="back">← {trackTitle}</a>
      ) : (
        <a href="#/library" className="back">← All questions</a>
      )}
      {around && around.position > 0 && (
        <div className="pager-steps">
          <PagerLink id={around.previous} trackId={trackId}>‹ Previous</PagerLink>
          <span>{around.position} of {around.total}{trackId ? ' in track' : around.filtered ? ' filtered' : ''}</span>
          <PagerLink id={around.next} trackId={trackId}>Next ›</PagerLink>
        </div>
      )}
    </nav>
  );
}

function PagerLink({ id, trackId, children }: { id: string | null; trackId: string | null; children: string }) {
  if (!id) return <span className="pager-link" aria-disabled="true">{children}</span>;
  return <a className="pager-link" href={questionHref(id, trackId)}>{children}</a>;
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { api, signedInEmail } from '../api';
import { useSummaries } from '../useSummaries';
import { AssessmentReportView } from '../components/AssessmentReport';
import { buildAssessmentReport, loadOutcomes, type NotesOutcome } from '../report';
import {
  hasAnswer,
  isUnanswered,
  oncePerSession,
  pickPresetSet,
  roundBudgetSeconds,
  scoreInterview,
  starterCode,
  totalTimeRange,
  type InterviewConfig,
  type InterviewReport,
  type Scored,
} from '../interview';
import {
  checkWarning,
  chargeSpent,
  EXTRA_TIME_OPTIONS,
  formatCountdown,
  formatSeconds,
  limitSeconds,
  remainingMs,
  urgency,
  type ExtraTime,
  type WarningReached,
} from '../timing';
import { techLabel } from '../components/QuestionCard';
import { InterviewHistory } from '../components/InterviewHistory';
import {
  addHistory,
  clearPaused,
  configForPreset,
  drawSet,
  estimateSet,
  historyEntry,
  loadHistory,
  loadPaused,
  mixedConfig,
  pauseSnapshot,
  PRESETS,
  recordInterviewActivity,
  resumeSession,
  singleConfig,
  storeHistory,
  storePaused,
  weakConfig,
  weakFocus,
  type HistoryEntry,
  type PausedInterview,
} from '../interviewPlus';
import { loadTracks } from '../tracks';
import '../interview.css';
import { Editor } from '../components/Editor';
import { languageFor } from '../indent';
import { QuizForm } from '../components/Quiz';
import { Statement } from '../components/Statement';
import { SplitPanes } from '../components/SplitPanes';
import { QuestionSidebar, type SideItem } from '../components/QuestionSidebar';
import { loadSidebarOpen, saveSidebarOpen } from '../layoutPrefs';
import { emptyAnswer, isAnswered, isCode, isWritten, quizTypeOf } from '../quiz';
import { FollowUpList, ResumePlanPanel } from '../components/ResumePlan';
import type { Question, QuizAnswer, ResumePlan } from '../types';

type Phase = 'setup' | 'running' | 'paused' | 'scoring' | 'done';

const MIXED = '__mixed';

interface Session {
  mode: InterviewConfig['timing'];
  extraTime: ExtraTime;
  queue: Question[];
  index: number;
  viewSince: number; // ms when the current question was last shown
  spentMs: Record<string, number>; // time shown per question, for the summary
  deadline: number; // per question: this question's end. Whole round: the round's end.
}

const DEFAULT_CONFIG: InterviewConfig = {
  technology: 'JAVA',
  difficulty: '',
  count: 5,
  timing: 'perQuestion',
  extraTime: 1,
};

/** With a plan, the questions come from the candidate's resume instead of a random draw, and the setup form is skipped. */
export function Interview({ preset }: { preset?: ResumePlan } = {}) {
  // The pool is the light list. Full questions are fetched only for the set that is drawn.
  const { questions: pool, error: poolError } = useSummaries();
  const [starting, setStarting] = useState(false);
  const learner = signedInEmail();
  // A paused interview survives a reload: it is kept on this device, and the page opens on it.
  const [paused, setPaused] = useState<PausedInterview | null>(() => loadPaused(learner));
  const [phase, setPhase] = useState<Phase>(() => (loadPaused(learner) ? 'paused' : 'setup'));
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory(learner));
  const [roundLabel, setRoundLabel] = useState('Interview');
  const [weakNote, setWeakNote] = useState<string | null>(null);
  const [weakBusy, setWeakBusy] = useState(false);
  const [config, setConfig] = useState<InterviewConfig>(DEFAULT_CONFIG);
  const [session, setSession] = useState<Session | null>(null);
  const [answers, setAnswers] = useState<Record<string, QuizAnswer>>({});
  const [now, setNow] = useState(() => Date.now());
  const [warned, setWarned] = useState<WarningReached>('none');
  const [announcement, setAnnouncement] = useState('');
  const [report, setReport] = useState<InterviewReport | null>(null);
  // The server's notes answer for each drawn question, asked once the set is scored.
  const [outcomes, setOutcomes] = useState<Record<string, NotesOutcome>>({});
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => loadSidebarOpen());
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const claimFinish = useRef(oncePerSession());
  // Latest values for the page-leave handler, which must not use stale closures.
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const roundLabelRef = useRef(roundLabel);
  roundLabelRef.current = roundLabel;

  const technologies = useMemo(() => Array.from(new Set((pool ?? []).map((q) => q.technology))), [pool]);
  const total = useMemo(() => {
    if (!pool) return null;
    // A plain setup shows the range its draw can take; a preset, mix or weak-area round shows a typical draw.
    if (!config.technologies && config.targetMinutes === undefined && !config.focusIds) return totalTimeRange(pool, config);
    const e = estimateSet(pool, config);
    return { minSeconds: e.seconds, maxSeconds: e.seconds, questions: e.questions };
  }, [pool, config]);
  const current = session?.queue[session.index];

  // The clock redraws a few times a second. The time left always comes from the deadline, not from counting ticks.
  useEffect(() => {
    if (phase !== 'running') return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [phase]);

  async function start() {
    if (!pool || starting) return;
    const picked = preset ? pickPresetSet(pool, preset.questionIds) : drawSet(pool, config);
    if (picked.length === 0) {
      setError(preset
        ? 'None of the questions chosen for this resume are available right now.'
        : 'No published questions match this setup. Try another level or technology.');
      return;
    }
    setStarting(true);
    let set: Question[];
    try {
      set = await Promise.all(picked.map((q) => api.question(q.id)));
    } catch (err) {
      setError((err as Error).message);
      return;
    } finally {
      setStarting(false);
    }
    const t = Date.now();
    const deadline = config.timing === 'wholeRound'
      ? t + roundBudgetSeconds(set, config.extraTime) * 1000
      : t + limitSeconds(set[0].timeLimitMinutes, config.extraTime) * 1000;
    claimFinish.current = oncePerSession();
    setError(null);
    setRoundLabel(config.label ?? (config.technologies ? 'Mixed technologies' : techLabel(config.technology)));
    setSession({ mode: config.timing, extraTime: config.extraTime, queue: set, index: 0, viewSince: t, spentMs: {}, deadline });
    setAnswers({});
    setReport(null);
    setOutcomes({});
    setWarned('none');
    setAnnouncement('');
    setNow(t);
    setPhase('running');
  }

  // Moves to another question. Time on the question being left is recorded for the summary.
  function goTo(target: number) {
    const t = Date.now();
    setSession((s) => {
      if (!s) return s;
      const spentMs = chargeSpent(s.spentMs, s.queue[s.index].id, s.viewSince, t);
      const deadline = s.mode === 'perQuestion'
        ? t + limitSeconds(s.queue[target].timeLimitMinutes, s.extraTime) * 1000
        : s.deadline;
      return { ...s, index: target, viewSince: t, spentMs, deadline };
    });
    setWarned('none');
    setAnnouncement('');
  }

  // Next, Skip, and the per-question timer all come here. The last question ends the interview.
  function advance() {
    if (!session) return;
    if (session.index + 1 < session.queue.length) goTo(session.index + 1);
    else void finish();
  }

  async function finish() {
    if (!session || !claimFinish.current()) return;
    const t = Date.now();
    setPhase('scoring');
    const spentMs = chargeSpent(session.spentMs, session.queue[session.index].id, session.viewSince, t);
    const scored: Scored[] = await Promise.all(session.queue.map(async (q) => {
      const usedSeconds = Math.round((spentMs[q.id] ?? 0) / 1000);
      const limit = limitSeconds(q.timeLimitMinutes, session.extraTime);
      const value = answersRef.current[q.id];
      const base = { question: q, usedSeconds, limitSeconds: limit };
      const quiz = quizTypeOf(q);
      if (quiz) {
        if (value === undefined || !isAnswered(quiz, value)) return { ...base, answered: false, passed: 0, failed: 0, passedAll: false };
        try {
          const r = await api.submitQuiz(q.id, value);
          return { ...base, answered: true, passed: r.passed, failed: r.failed, passedAll: r.passedAll, explanation: r.explanation, correctAnswers: r.correctAnswers };
        } catch {
          return { ...base, answered: true, passed: 0, failed: 0, passedAll: false };
        }
      }
      if (isWritten(q)) {
        // Saved so the learner keeps it, and shown with the model answer. Not scored in the interview.
        const body = typeof value === 'string' ? value.trim() : '';
        if (!body) return { ...base, answered: false, written: true, passed: 0, failed: 0, passedAll: false };
        try {
          const w = await api.submitWritten(q.id, body);
          return { ...base, answered: true, written: true, passed: 0, failed: 0, passedAll: false, modelAnswer: w.modelAnswer };
        } catch {
          return { ...base, answered: true, written: true, passed: 0, failed: 0, passedAll: false };
        }
      }
      const code = typeof value === 'string' ? value : '';
      if (isUnanswered(q, code)) return { question: q, answered: false, passed: 0, failed: 0, passedAll: false, usedSeconds, limitSeconds: limit };
      try {
        const r = await api.submit(q.id, code);
        return { question: q, answered: true, passed: r.passed, failed: r.failed, passedAll: r.passedAll, usedSeconds, limitSeconds: limit };
      } catch {
        return { question: q, answered: true, passed: 0, failed: 0, passedAll: false, usedSeconds, limitSeconds: limit };
      }
    }));
    // Every drawn question is asked: the server returns notes only for the ones the learner has submitted.
    const notes = await loadOutcomes(session.queue, (id) => api.assessmentNotes(id));
    setOutcomes(notes);
    const scoredReport = scoreInterview(scored);
    setReport(scoredReport);
    // The finished round joins the history, the review queue and the activity log on this device.
    const nextHistory = addHistory(loadHistory(learner), historyEntry(roundLabelRef.current, scoredReport, new Date()));
    storeHistory(learner, nextHistory);
    setHistory(nextHistory);
    recordInterviewActivity(learner, scored);
    clearPaused(learner);
    setPaused(null);
    setPhase('done');
  }

  // Running clock: when time is up, a per-question clock moves on and the round clock submits everything.
  // Each deadline check uses the latest redraw time, so a clock that just reset cannot fire twice.
  useEffect(() => {
    if (phase !== 'running' || !session) return;
    const left = remainingMs(session.deadline, now);
    if (left <= 0) {
      if (session.mode === 'perQuestion') advance();
      else void finish();
      return;
    }
    const next = checkWarning(warned, left);
    if (next.reached !== warned) setWarned(next.reached);
    if (next.announce) setAnnouncement(next.announce === 'one' ? '1 minute left' : '5 minutes left');
    // advance and finish are rebuilt on every render; the deadline check only needs the values below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, session, now, warned]);

  // Starts each question with its own starter code the first time it is shown.
  useEffect(() => {
    if (phase !== 'running' || !current) return;
    // Only code questions start from a template; quiz and written answers start empty.
    if (isCode(current) && answersRef.current[current.id] === undefined) {
      setAnswers((a) => ({ ...a, [current.id]: starterCode(current) }));
    }
  }, [phase, current]);

  // Keeps the round on this device with the time left. The clock does not run while it is paused.
  function snapshotNow(): PausedInterview | null {
    const s = sessionRef.current;
    if (!s) return null;
    return pauseSnapshot(s, answersRef.current, Date.now(), roundLabelRef.current);
  }

  function pause() {
    const snap = snapshotNow();
    if (!snap) return;
    storePaused(learner, snap);
    setPaused(snap);
    setSession(null);
    setPhase('paused');
  }

  async function resume() {
    if (!paused || starting) return;
    setStarting(true);
    let set: Question[];
    try {
      set = await Promise.all(paused.ids.map((id) => api.question(id)));
    } catch (err) {
      setError((err as Error).message);
      return;
    } finally {
      setStarting(false);
    }
    const t = Date.now();
    claimFinish.current = oncePerSession();
    setError(null);
    setRoundLabel(paused.label);
    setSession(resumeSession(paused, set, t));
    setAnswers(paused.answers);
    setReport(null);
    setOutcomes({});
    setWarned('none');
    setAnnouncement('');
    setNow(t);
    setPhase('running');
  }

  function discardPaused() {
    clearPaused(learner);
    setPaused(null);
    setError(null);
    setPhase('setup');
  }

  // Leaving the page or the route while a round runs pauses it, so a reload or a stray click loses nothing.
  useEffect(() => {
    const save = () => {
      if (phaseRef.current !== 'running') return;
      const snap = snapshotNow();
      if (snap) storePaused(learner, snap);
    };
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      save();
    };
    // snapshotNow reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learner]);

  async function practiseWeak() {
    if (!pool || weakBusy) return;
    setWeakBusy(true);
    setWeakNote(null);
    try {
      const [dashboard, tracks] = await Promise.all([api.progress(), loadTracks()]);
      const focus = weakFocus(tracks, pool, dashboard.questions);
      if (focus.ids.length === 0) {
        setWeakNote('Nothing to practise yet. Try a few questions first and your weak areas will show up here.');
      } else {
        setConfig(weakConfig(focus, config));
        setWeakNote(focus.areas.length > 0
          ? `Practising ${focus.ids.length} questions from: ${focus.areas.join(', ')}.`
          : `Practising ${focus.ids.length} questions you tried and have not solved yet.`);
      }
    } catch (err) {
      setWeakNote(`Could not load your progress: ${(err as Error).message}`);
    } finally {
      setWeakBusy(false);
    }
  }

  function toggleSidebar() {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    saveSidebarOpen(next);
  }

  if (phase === 'setup' && preset) {
    return (
      <section className="interview">
        <h1>Resume-based interview</h1>
        {(error ?? poolError) && <p role="alert" className="error">{error ?? poolError}</p>}
        {!pool && !(error ?? poolError) && <p>Loading questions…</p>}
        {pool && <ResumePlanPanel plan={preset} starting={starting} onStart={start} />}
      </section>
    );
  }

  if (phase === 'setup') {
    return (
      <section className="interview">
        <h1>Timed mock interview</h1>
        <p className="muted">Random questions with a time limit. Tests run only when you submit, and you get a scored summary at the end.</p>
        {(error ?? poolError) && <p role="alert" className="error">{error ?? poolError}</p>}
        {!pool && !(error ?? poolError) && <p>Loading questions…</p>}
        {pool && (
          <Setup
            config={config}
            setConfig={setConfig}
            technologies={technologies}
            totalLabel={total ? totalLabel(total) : ''}
            onStart={start}
            onWeak={() => void practiseWeak()}
            weakBusy={weakBusy}
            weakNote={weakNote}
            clearWeakNote={() => setWeakNote(null)}
          />
        )}
        <InterviewHistory history={history} />
      </section>
    );
  }

  if (phase === 'paused' && paused) {
    const secondsLeft = Math.round(paused.remainingMs / 1000);
    return (
      <section className="interview">
        <h1>Interview paused</h1>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="paused-card">
          <p>
            <strong>{paused.label}</strong>: question {paused.index + 1} of {paused.ids.length}, with {formatSeconds(secondsLeft)} left
            {paused.mode === 'wholeRound' ? ' on the round clock' : ' on this question'}.
          </p>
          <p className="muted">The clock is stopped. Your answers are kept on this device. Resume when you are ready.</p>
          <div className="actions">
            <button type="button" onClick={() => void resume()} disabled={starting}>{starting ? 'Resuming…' : 'Resume interview'}</button>
            <button type="button" className="secondary" onClick={discardPaused}>Discard and start over</button>
          </div>
        </div>
      </section>
    );
  }

  if (phase === 'done' && report) {
    return (
      <section className="interview interview-done">
        <div className="print-only print-head">
          <p><strong>CodeMaster AI</strong> interview report</p>
          <p>{roundLabel} · {new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <h1>Interview summary</h1>
        <p className="muted">{roundLabel}</p>
        <p className="score">{report.score}% <span className="muted">({report.solved} of {report.total} fully solved)</span></p>
        <p className="time-total">Time used {formatSeconds(report.usedSeconds)} of {formatSeconds(report.budgetSeconds)}</p>
        <AssessmentReportView model={buildAssessmentReport(report.rows, pool ?? [], outcomes)} />
        {preset && <FollowUpList followUps={preset.followUps} heading="Talk through these next" />}
        <div className="actions no-print">
          <button type="button" onClick={() => setPhase('setup')}>New interview</button>
          <button type="button" className="secondary" onClick={() => window.print()}>Download PDF</button>
        </div>
        <div className="no-print"><InterviewHistory history={history} /></div>
      </section>
    );
  }

  if (phase === 'scoring' || !session || !current) {
    return (
      <section className="interview">
        <p className="muted">Scoring your answers…</p>
      </section>
    );
  }

  const left = remainingMs(session.deadline, now);
  const level = urgency(left);
  const index = session.index;
  const roundClock = session.mode === 'wholeRound';
  const value = answers[current.id];

  // The question list: every question in the round, with whether it has an answer yet. Whole-round timing lets
  // the learner jump between questions from the list; per-question timing moves on in order only.
  const sideItems: SideItem[] = session.queue.map((q, i): SideItem => {
    const done = hasAnswer(q, answers[q.id]);
    return {
      id: q.id,
      title: q.title,
      label: done ? 'Answered' : 'Not answered',
      state: done ? 'done' : 'todo',
      current: i === index,
      onSelect: roundClock ? () => goTo(i) : undefined,
    };
  });

  const answerControl = quizTypeOf(current) ? (
    <QuizForm
      question={current}
      value={value ?? emptyAnswer(quizTypeOf(current)!)}
      onChange={(v) => setAnswers((a) => ({ ...a, [current.id]: v }))}
    />
  ) : isWritten(current) ? (
    <label className="written-answer">
      Your answer (saved when the interview ends)
      <textarea
        rows={10}
        spellCheck={false}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => setAnswers((a) => ({ ...a, [current.id]: e.target.value }))}
      />
    </label>
  ) : (
    <Editor
      label="Answer"
      language={languageFor(current.technology)}
      value={typeof value === 'string' ? value : ''}
      onChange={(v) => setAnswers((a) => ({ ...a, [current.id]: v }))}
    />
  );

  return (
    <section className="interview running">
      <div className="interview-bar">
        <span>Question {index + 1} of {session.queue.length}</span>
        <span
          role="timer"
          aria-label={roundClock ? 'Round time left' : 'Time left'}
          className={`timer ${level}`}
        >
          {formatCountdown(left)}
        </span>
        <span className="bar-actions">
          <button type="button" className="secondary" onClick={pause}>Pause</button>
          <button type="button" onClick={() => void finish()}>End and score</button>
        </span>
      </div>
      <p className="muted">
        {roundClock
          ? 'One shared clock for the whole round. You can move between questions.'
          : `This question's time limit is ${Math.round(limitSeconds(current.timeLimitMinutes, session.extraTime) / 60)} min. When it runs out, the next question opens.`}
      </p>
      <div className={`interview-body${sidebarOpen ? '' : ' side-closed'}`}>
        <QuestionSidebar items={sideItems} open={sidebarOpen} onToggle={toggleSidebar} heading="Questions" />
        <div className="interview-main">
          <SplitPanes
            label="statement and answer"
            left={
              <section className="interview-statement">
                <h2>{current.title}</h2>
                <Statement question={current} headingLevel={3} />
              </section>
            }
            right={
              <div className="interview-answer">
                {answerControl}
                <div className="actions">
                  {roundClock && index > 0 && (
                    <button type="button" className="link" onClick={() => goTo(index - 1)}>Previous</button>
                  )}
                  {!roundClock && (
                    <button type="button" className="link" onClick={advance}>Skip</button>
                  )}
                  <button type="button" onClick={advance}>
                    {index + 1 < session.queue.length ? 'Next question' : 'Finish'}
                  </button>
                </div>
              </div>
            }
          />
        </div>
      </div>
      <div aria-live="polite" className="visually-hidden interview-announcement">{announcement}</div>
    </section>
  );
}

function totalLabel(total: { minSeconds: number; maxSeconds: number; questions: number }): string {
  if (total.questions === 0) return 'No matching questions for this setup.';
  const lo = Math.round(total.minSeconds / 60);
  const hi = Math.round(total.maxSeconds / 60);
  const span = lo === hi ? `${lo} min` : `${lo} to ${hi} min`;
  return `Total time: ${span} across ${total.questions} ${total.questions === 1 ? 'question' : 'questions'}. The exact total is set when you start.`;
}

function Setup({ config, setConfig, technologies, totalLabel: totalText, onStart, onWeak, weakBusy, weakNote, clearWeakNote }: {
  config: InterviewConfig;
  setConfig: (c: InterviewConfig) => void;
  technologies: string[];
  totalLabel: string;
  onStart: () => void;
  onWeak: () => void;
  weakBusy: boolean;
  weakNote: string | null;
  clearWeakNote: () => void;
}) {
  const focused = config.focusIds !== undefined;
  const mixed = !focused && config.technologies !== undefined;
  return (
    <form className="setup" onSubmit={(e) => { e.preventDefault(); onStart(); }}>
      <fieldset className="presets">
        <legend>Quick start</legend>
        <div className="preset-row">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="secondary"
              aria-pressed={config.label === p.label}
              title={p.description}
              onClick={() => { clearWeakNote(); setConfig(configForPreset(p, technologies, config)); }}
            >
              {p.label}
            </button>
          ))}
          <button type="button" className="secondary" aria-pressed={focused} disabled={weakBusy} onClick={onWeak}>
            {weakBusy ? 'Finding your weak areas…' : 'Practise my weak areas'}
          </button>
        </div>
        {weakNote && <p role="status" className="muted preset-note">{weakNote}</p>}
        {config.targetMinutes !== undefined && !focused && (
          <p className="muted preset-note">
            {config.label}: {config.technologies && config.technologies.length > 0 ? config.technologies.map(techLabel).join(', ') : 'every technology'}.
            Questions are drawn in turn until about {config.targetMinutes} minutes are filled, on one shared clock.
          </p>
        )}
      </fieldset>
      <label>Technology
        <select
          value={mixed ? MIXED : config.technology}
          disabled={focused}
          onChange={(e) => {
            clearWeakNote();
            setConfig(e.target.value === MIXED ? mixedConfig(technologies, config) : singleConfig(e.target.value, config));
          }}
        >
          {technologies.map((t) => <option key={t} value={t}>{techLabel(t)}</option>)}
          <option value={MIXED}>Mixed technologies</option>
        </select>
      </label>
      <label>Level
        <select value={config.difficulty} disabled={focused} onChange={(e) => setConfig({ ...config, difficulty: e.target.value })}>
          <option value="">Mixed</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
      </label>
      <label>Questions
        <input type="number" min={1} max={20} value={config.count} onChange={(e) => setConfig({ ...config, count: Number(e.target.value) })} />
      </label>
      <label>Timing
        <select value={config.timing} onChange={(e) => setConfig({ ...config, timing: e.target.value as InterviewConfig['timing'] })}>
          <option value="perQuestion">Per question</option>
          <option value="wholeRound">Whole round</option>
        </select>
      </label>
      <label>Extra time
        <select
          value={String(config.extraTime)}
          onChange={(e) => setConfig({ ...config, extraTime: Number(e.target.value) as ExtraTime })}
        >
          {EXTRA_TIME_OPTIONS.map((x) => (
            <option key={x} value={String(x)}>{x === 1 ? 'None (1x)' : `${x}x`}</option>
          ))}
        </select>
      </label>
      <p className="total-time">{totalText}</p>
      <button type="submit" className="btn-lg">Start interview</button>
    </form>
  );
}

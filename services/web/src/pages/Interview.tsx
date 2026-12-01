import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { pickInterviewSet, scoreInterview, type InterviewConfig, type InterviewReport } from '../interview';
import { techLabel } from '../components/QuestionCard';
import { Editor } from '../components/Editor';
import { springStarter } from '../starter';
import type { Question } from '../types';

type Phase = 'setup' | 'running' | 'done';

export function Interview() {
  const [pool, setPool] = useState<Question[] | null>(null);
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<InterviewConfig>({ technology: 'JAVA', difficulty: '', count: 5, minutesPerQuestion: 10 });
  const [queue, setQueue] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => {
    api.questions().then(setPool).catch((err) => setError((err as Error).message));
  }, []);

  const technologies = useMemo(() => Array.from(new Set((pool ?? []).map((q) => q.technology))), [pool]);
  const current = queue[index];

  function start() {
    if (!pool) return;
    const set = pickInterviewSet(pool, config);
    if (set.length === 0) {
      setError('No published questions match this setup. Try another level or technology.');
      return;
    }
    setError(null);
    setQueue(set);
    setIndex(0);
    setAnswers({});
    setReport(null);
    setSecondsLeft(config.minutesPerQuestion * 60);
    setPhase('running');
  }

  // Advances past the current question. Used by Next, Skip, and the timer.
  function advance() {
    if (index + 1 < queue.length) {
      setIndex(index + 1);
      setSecondsLeft(config.minutesPerQuestion * 60);
    } else {
      void finish();
    }
  }

  async function finish() {
    setBusy(true);
    const scored = await Promise.all(queue.map(async (q) => {
      const code = answersRef.current[q.id] ?? '';
      if (!code.trim()) return { question: q, passed: 0, failed: 0, passedAll: false, answered: false };
      try {
        const r = await api.submit(q.id, code);
        return { question: q, passed: r.passed, failed: r.failed, passedAll: r.passedAll, answered: true };
      } catch {
        return { question: q, passed: 0, failed: 0, passedAll: false, answered: true };
      }
    }));
    setReport(scoreInterview(scored));
    setBusy(false);
    setPhase('done');
  }

  // Countdown for the current question. When it reaches zero the question is closed and the next one opens.
  useEffect(() => {
    if (phase !== 'running') return;
    if (secondsLeft <= 0) {
      advance();
      return;
    }
    const t = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
    // advance is recreated each render; the timer only needs secondsLeft and phase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, secondsLeft]);

  // Starts each question with its own starter code the first time it is shown.
  useEffect(() => {
    if (phase !== 'running' || !current) return;
    if (answersRef.current[current.id] === undefined) {
      const starter = current.signature
        ? current.signature + '\n    // your solution here\n}'
        : springStarter(current.constraints);
      setAnswers((a) => ({ ...a, [current.id]: starter }));
    }
  }, [phase, current]);

  if (error && phase === 'setup') {
    return (
      <section className="interview">
        <h1>Timed mock interview</h1>
        <p role="alert" className="error">{error}</p>
        <Setup config={config} setConfig={setConfig} technologies={technologies} onStart={start} />
      </section>
    );
  }
  if (!pool) return <p>Loading questions…</p>;

  if (phase === 'setup') {
    return (
      <section className="interview">
        <h1>Timed mock interview</h1>
        <p className="muted">Random questions, a countdown per question, and tests run only when you submit. You get a scored summary at the end.</p>
        <Setup config={config} setConfig={setConfig} technologies={technologies} onStart={start} />
      </section>
    );
  }

  if (phase === 'done' && report) {
    return (
      <section className="interview">
        <h1>Interview summary</h1>
        <p className="score">{report.score}% <span className="muted">({report.solved} of {report.total} fully solved)</span></p>
        <ul className="report">
          {report.rows.map((r) => (
            <li key={r.question.id}>
              <a href={`#/q/${encodeURIComponent(r.question.id)}`}>{r.question.title}</a>
              <span>{!r.answered ? 'Skipped' : r.passedAll ? 'Passed' : `${r.passed} passed, ${r.failed} failed`}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setPhase('setup')}>New interview</button>
      </section>
    );
  }

  if (!current) return null;
  const mm = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
  const ss = (secondsLeft % 60).toString().padStart(2, '0');

  return (
    <section className="interview running">
      <div className="interview-bar">
        <span>Question {index + 1} of {queue.length}</span>
        <span className={`timer ${secondsLeft <= 30 ? 'low' : ''}`} aria-label="Time left">{mm}:{ss}</span>
        <button type="button" onClick={() => void finish()} disabled={busy}>End and score</button>
      </div>
      <h2>{current.title}</h2>
      <p>{current.statement}</p>
      <pre className="example">{current.examples.map((ex) => `Input: ${ex.input}\nOutput: ${ex.output}`).join('\n\n')}</pre>
      <Editor
        label="Answer"
        value={answers[current.id] ?? ''}
        onChange={(v) => setAnswers((a) => ({ ...a, [current.id]: v }))}
      />
      <div className="actions">
        <button type="button" className="link" onClick={advance}>Skip</button>
        <button type="button" onClick={advance}>{index + 1 < queue.length ? 'Next question' : 'Finish'}</button>
      </div>
    </section>
  );
}

function Setup({ config, setConfig, technologies, onStart }: {
  config: InterviewConfig;
  setConfig: (c: InterviewConfig) => void;
  technologies: string[];
  onStart: () => void;
}) {
  return (
    <form className="setup" onSubmit={(e) => { e.preventDefault(); onStart(); }}>
      <label>Technology
        <select value={config.technology} onChange={(e) => setConfig({ ...config, technology: e.target.value })}>
          {technologies.map((t) => <option key={t} value={t}>{techLabel(t)}</option>)}
        </select>
      </label>
      <label>Level
        <select value={config.difficulty} onChange={(e) => setConfig({ ...config, difficulty: e.target.value })}>
          <option value="">Mixed</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
      </label>
      <label>Questions
        <input type="number" min={1} max={20} value={config.count} onChange={(e) => setConfig({ ...config, count: Number(e.target.value) })} />
      </label>
      <label>Minutes per question
        <input type="number" min={1} max={60} value={config.minutesPerQuestion} onChange={(e) => setConfig({ ...config, minutesPerQuestion: Number(e.target.value) })} />
      </label>
      <button type="submit">Start interview</button>
    </form>
  );
}

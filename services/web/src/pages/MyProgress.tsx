import { useEffect, useMemo, useState } from 'react';
import { api, signedInEmail } from '../api';
import { refreshSummaries } from '../summaries';
import { techLabel } from '../components/QuestionCard';
import { StatusBadge } from '../components/StatusBadge';
import { questionHref } from '../navigation';
import { recent, statusOf, suggestion, tally, type Tally } from '../progress';
import { buildCalendar, countsFromProgress, loadActivity, mergeCounts } from '../activity';
import { loadGoal, solvedThisWeek, storeGoal } from '../goal';
import { areaMasteries, trackMasteries, weakTracks } from '../mastery';
import { todayKey } from '../review';
import { loadTracks, type Track } from '../tracks';
import { ActivityCalendar, MasteryPanel, WeakAreas, WeeklyGoal } from '../components/ProgressPanels';
import type { Dashboard, QuestionSummary } from '../types';
import { maskEmail } from '../mask';
import { CardSkeletons, SkeletonRegion } from '../components/Skeleton';
import { copy } from '../copy';
import '../tracks.css';
import '../progress.css';

const LEVELS = ['EASY', 'MEDIUM', 'HARD'];

export function MyProgress() {
  // The progress figures need the dashboard and the light list. The list's last copy is used while it refreshes.
  const [data, setData] = useState<{ questions: QuestionSummary[]; dashboard: Dashboard } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The concept tracks are an extra: without them the mastery and weak-area panels are empty and the rest still works.
  const [tracks, setTracks] = useState<Track[]>([]);
  const email = signedInEmail();
  const [goal, setGoal] = useState(() => loadGoal(email));
  const today = todayKey();

  useEffect(() => {
    Promise.all([refreshSummaries(), api.progress()])
      .then(([questions, dashboard]) => setData({ questions, dashboard }))
      .catch((err) => setError((err as Error).message));
    loadTracks().then(setTracks).catch(() => {});
  }, []);

  const loadedQuestions = data?.questions;
  const loadedProgress = data?.dashboard.questions;
  const masteries = useMemo(
    () => (loadedQuestions && loadedProgress ? areaMasteries(tracks, loadedQuestions, loadedProgress) : []),
    [tracks, loadedQuestions, loadedProgress],
  );
  const weak = useMemo(
    () => (loadedQuestions && loadedProgress ? weakTracks(trackMasteries(tracks, loadedQuestions, loadedProgress), 5) : []),
    [tracks, loadedQuestions, loadedProgress],
  );
  // Days from the server's progress, and the days this device saw a submission. The larger count wins for each day.
  const calendar = useMemo(
    () => buildCalendar(mergeCounts(countsFromProgress(loadedProgress ?? {}), loadActivity(email)), today),
    [loadedProgress, email, today],
  );

  if (error) return <p role="alert" className="error">{copy.progress.loadError(error)}</p>;
  if (!data) {
    return (
      <SkeletonRegion label={copy.progress.loading} className="dashboard">
        <span className="skeleton title" />
        <div className="stats"><CardSkeletons count={4} /></div>
        <span className="skeleton block" />
        <span className="skeleton block" />
      </SkeletonRegion>
    );
  }

  const { questions, dashboard } = data;
  const progress = dashboard.questions;
  const [all] = tally(questions, progress, () => 'all');
  const totals = all ?? { key: 'all', solved: 0, attempted: 0, total: 0 };
  const byTechnology = tally(questions, progress, (q) => q.technology).sort((a, b) => b.total - a.total);
  const byLevel = tally(questions, progress, (q) => q.difficulty)
    .sort((a, b) => LEVELS.indexOf(a.key) - LEVELS.indexOf(b.key));
  const latest = recent(questions, progress, 10);
  const next = suggestion(questions, progress);

  return (
    <div className="dashboard">
      <header>
        <h1>{copy.progress.title}</h1>
        <p className="progress-line">{copy.progress.line(totals.solved, dashboard.currentStreak)}</p>
        {email && (
          <p className="muted">
            Signed in as <span aria-hidden="true">{maskEmail(email)}</span>
            <span className="visually-hidden">{email}</span>
          </p>
        )}
      </header>

      <section className="stats" aria-label="Summary">
        <Stat label={copy.progress.solved} value={`${totals.solved} of ${totals.total}`} />
        <Stat label={copy.progress.attempted} value={String(totals.attempted)} />
        <Stat label={copy.progress.streak} value={days(dashboard.currentStreak)} />
        <Stat label={copy.progress.longest} value={days(dashboard.longestStreak)} />
      </section>

      {next && (
        <p>
          <a className="button" href={questionHref(next.id)}>
            {statusOf(progress, next.id) === 'attempted' ? 'Continue' : 'Start'}: {next.title}
          </a>
        </p>
      )}

      <ActivityCalendar days={calendar} />
      <WeeklyGoal
        goal={goal}
        solved={solvedThisWeek(progress, today)}
        onChange={(value) => {
          setGoal(value);
          storeGoal(email, value);
        }}
      />
      <MasteryPanel areas={masteries} />
      <WeakAreas rows={weak} />

      <Bars title="By technology" rows={byTechnology} label={techLabel} />
      <Bars title="By level" rows={byLevel} label={(key) => key.charAt(0) + key.slice(1).toLowerCase()} />

      <section className="panel">
        <h2>Recent activity</h2>
        {latest.length === 0 && <p className="muted">Nothing submitted yet. Solve a question and it will appear here.</p>}
        <ul className="report">
          {latest.map(({ question, progress: entry }) => (
            <li key={question.id}>
              <a href={questionHref(question.id)}>{question.title}</a>
              <span className="recent-meta">
                <StatusBadge status={statusOf(progress, question.id)} />
                <span className="muted">
                  {entry.attempts === 1 ? '1 attempt' : `${entry.attempts} attempts`} · {new Date(entry.lastAttemptAt).toLocaleString()}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function days(count: number): string {
  return count === 1 ? '1 day' : `${count} days`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="muted">{label}</span>
      <strong className="mono">{value}</strong>
    </div>
  );
}

function Bars({ title, rows, label }: { title: string; rows: Tally[]; label: (key: string) => string }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {rows.map((row) => (
        <div className="bar-row" key={row.key}>
          <span>{label(row.key)}</span>
          <progress max={row.total} value={row.solved} aria-label={`${label(row.key)} solved`} />
          <span className="muted">
            {row.solved} of {row.total} solved{row.attempted > 0 ? `, ${row.attempted} in progress` : ''}
          </span>
        </div>
      ))}
    </section>
  );
}

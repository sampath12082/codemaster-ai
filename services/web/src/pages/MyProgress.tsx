import { useEffect, useState } from 'react';
import { api, signedInEmail } from '../api';
import { refreshSummaries } from '../summaries';
import { techLabel } from '../components/QuestionCard';
import { StatusBadge } from '../components/StatusBadge';
import { questionHref } from '../navigation';
import { recent, statusOf, suggestion, tally, type Tally } from '../progress';
import type { Dashboard, QuestionSummary } from '../types';

const LEVELS = ['EASY', 'MEDIUM', 'HARD'];

export function MyProgress() {
  // The progress figures need the dashboard and the light list. The list's last copy is used while it refreshes.
  const [data, setData] = useState<{ questions: QuestionSummary[]; dashboard: Dashboard } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([refreshSummaries(), api.progress()])
      .then(([questions, dashboard]) => setData({ questions, dashboard }))
      .catch((err) => setError((err as Error).message));
  }, []);

  if (error) return <p role="alert" className="error">Could not load your progress: {error}</p>;
  if (!data) return <p>Loading your progress…</p>;

  const { questions, dashboard } = data;
  const progress = dashboard.questions;
  const [all] = tally(questions, progress, () => 'all');
  const totals = all ?? { key: 'all', solved: 0, attempted: 0, total: 0 };
  const byTechnology = tally(questions, progress, (q) => q.technology).sort((a, b) => b.total - a.total);
  const byLevel = tally(questions, progress, (q) => q.difficulty)
    .sort((a, b) => LEVELS.indexOf(a.key) - LEVELS.indexOf(b.key));
  const latest = recent(questions, progress, 10);
  const next = suggestion(questions, progress);
  const email = signedInEmail();

  return (
    <div className="dashboard">
      <header>
        <h1>My progress</h1>
        {email && <p className="muted">Signed in as {email}</p>}
      </header>

      <section className="stats" aria-label="Summary">
        <Stat label="Solved" value={`${totals.solved} of ${totals.total}`} />
        <Stat label="Attempted, not solved" value={String(totals.attempted)} />
        <Stat label="Current streak" value={days(dashboard.currentStreak)} />
        <Stat label="Longest streak" value={days(dashboard.longestStreak)} />
      </section>

      {next && (
        <p>
          <a className="button" href={questionHref(next.id)}>
            {statusOf(progress, next.id) === 'attempted' ? 'Continue' : 'Start'}: {next.title}
          </a>
        </p>
      )}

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
      <strong>{value}</strong>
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

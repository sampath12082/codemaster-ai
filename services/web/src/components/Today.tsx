import { statusOf, type ProgressMap } from '../progress';
import { questionHref } from '../navigation';
import type { QuestionSummary } from '../types';
import { preloadEditor } from './Editor';
import { techLabel } from './QuestionCard';
import { StatusBadge } from './StatusBadge';

/** The question of the day, as a card that opens it. */
export function DailyCard({ question, progress }: { question: QuestionSummary | null; progress: ProgressMap }) {
  if (!question) {
    return <p className="muted">Nothing left to try: every question is solved. Come back when new ones are added.</p>;
  }
  return (
    <a className="today-card daily-card" href={questionHref(question.id)} onMouseEnter={preloadEditor} onFocus={preloadEditor}>
      <span className="rail-title">{question.title}</span>
      <span className="rail-meta">
        <span className="tech">{techLabel(question.technology)}</span>
        <span className={`pill ${question.difficulty.toLowerCase()}`}>{question.difficulty.toLowerCase()}</span>
        <span className="time-limit">{question.timeLimitMinutes} min</span>
        <StatusBadge status={statusOf(progress, question.id)} />
      </span>
      <span className="daily-cta" aria-hidden="true">Start today&rsquo;s challenge &rarr;</span>
    </a>
  );
}

/** The short strip above the library: today's challenge and how many reviews are due. */
export function TodayStrip({ daily, progress, dueCount }: { daily: QuestionSummary | null; progress: ProgressMap; dueCount: number }) {
  return (
    <div className="today" role="group" aria-label="Today">
      <section aria-labelledby="today-daily">
        <h2 id="today-daily">Daily challenge</h2>
        <DailyCard question={daily} progress={progress} />
      </section>
      <section aria-labelledby="today-review">
        <h2 id="today-review">Review</h2>
        <a className="today-card review-link" href="#/review">
          <span className="rail-title">{dueCount === 0 ? 'Nothing due for review' : dueCount === 1 ? '1 question due for review' : `${dueCount} questions due for review`}</span>
          <span className="muted">{dueCount === 0 ? 'Missed and flagged questions come back here.' : 'Missed and flagged questions, back after 1, 3, 7 and 14 days.'}</span>
        </a>
      </section>
    </div>
  );
}

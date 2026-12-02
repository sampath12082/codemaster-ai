import { statusOf, type ProgressMap } from '../progress';
import { questionHref } from '../navigation';
import { copy } from '../copy';
import type { QuestionSummary } from '../types';
import { Icon } from './Icon';
import { preloadEditor } from './Editor';
import { techLabel } from './QuestionCard';
import { StatusBadge } from './StatusBadge';

/** The question of the day, as the one featured card on the page. Its call to action is the page's primary button. */
export function DailyCard({ question, progress }: { question: QuestionSummary | null; progress: ProgressMap }) {
  if (!question) {
    return <p className="muted">{copy.library.dailyDone}</p>;
  }
  return (
    <a className="today-card daily-card" href={questionHref(question.id)} onMouseEnter={preloadEditor} onFocus={preloadEditor}>
      <span className="rail-title">{question.title}</span>
      <span className="rail-meta">
        <span className="tech">{techLabel(question.technology)}</span>
        <span className={`pill ${question.difficulty.toLowerCase()}`}>{question.difficulty.toLowerCase()}</span>
        <span className="time-limit mono">{question.timeLimitMinutes} min</span>
        <StatusBadge status={statusOf(progress, question.id)} />
      </span>
      <span className="daily-cta" aria-hidden="true">{copy.library.dailyCta} <Icon name="arrow" size={18} /></span>
    </a>
  );
}

/**
 * The band at the top of the library: the page title with a blinking block cursor, one line of description, the counts
 * in monospace, and (on the plain library) the daily challenge as the single featured card with the review status.
 */
export function LibraryHero({ daily, progress, dueCount, total, solved, showDaily }: {
  daily: QuestionSummary | null;
  progress: ProgressMap;
  dueCount: number;
  total: number;
  solved: number;
  showDaily: boolean;
}) {
  return (
    <section className="hero" aria-labelledby="library-title">
      <div className="hero-copy">
        <h1 id="library-title">{copy.library.title}<span className="cursor" aria-hidden="true" /></h1>
        <p className="hero-blurb">{copy.library.blurb}</p>
        <p className="hero-stats mono">
          <span>{copy.library.totals(solved, total)}</span>
        </p>
        {showDaily && (
          <a className="hero-review" href="#/review">
            <Icon name="review" size={18} />
            <span>
              <strong>{copy.library.reviewLink(dueCount)}.</strong> {copy.library.reviewHint(dueCount)}
            </span>
          </a>
        )}
      </div>
      {showDaily && (
        <div className="hero-daily" role="group" aria-labelledby="today-daily">
          <h2 id="today-daily">{copy.library.dailyHeading}</h2>
          <DailyCard question={daily} progress={progress} />
        </div>
      )}
    </section>
  );
}

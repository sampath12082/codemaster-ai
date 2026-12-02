import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { DailyCard } from '../components/Today';
import { techLabel } from '../components/QuestionCard';
import { questionHref } from '../navigation';
import type { ProgressMap } from '../progress';
import { dueLabel, INTERVALS, type Scheduled } from '../review';
import { useDaily, useReview } from '../useReview';
import { useSummaries } from '../useSummaries';
import { EmptyState } from '../components/EmptyState';
import { SkeletonRegion } from '../components/Skeleton';
import '../library.css';

const UPCOMING_SHOWN = 12;

/** Today's challenge, the questions due for review, and what comes next. Everything here is kept on this device. */
export function Review() {
  const { questions, error } = useSummaries();
  const [progress, setProgress] = useState<ProgressMap>({});
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api
      .progress()
      .then((d) => {
        setProgress(d.questions ?? {});
        setReady(true);
      })
      .catch(() => setReady(false));
  }, []);

  const review = useReview(questions, progress, ready);
  const daily = useDaily(questions, progress, ready);
  const byId = useMemo(() => new Map((questions ?? []).map((q) => [q.id, q])), [questions]);

  if (!questions && error) return <p role="alert" className="error">Could not load questions: {error}</p>;
  if (!questions) {
    return (
      <SkeletonRegion label="Loading your review…" className="review-page">
        <span className="skeleton title" />
        <span className="skeleton block" />
        <span className="skeleton block" />
      </SkeletonRegion>
    );
  }

  const row = ({ id, item }: Scheduled) => {
    const q = byId.get(id);
    if (!q) return null;
    return (
      <li key={id}>
        <a className="today-card review-row" href={questionHref(id)}>
          <span className="rail-title">{q.title}</span>
          <span className="rail-meta">
            <span className="tech">{techLabel(q.technology)}</span>
            <span className={`pill ${q.difficulty.toLowerCase()}`}>{q.difficulty.toLowerCase()}</span>
            <span className="chip">{item.reason === 'flagged' ? 'Flagged' : 'Missed'}</span>
            <span className="muted">Review {item.stage + 1} of {INTERVALS.length}</span>
            <span className="review-due">{dueLabel(item.due, review.today)}</span>
          </span>
        </a>
      </li>
    );
  };

  return (
    <div className="review-page">
      <header>
        <h1>Review</h1>
        <p className="muted">
          Questions you missed or flagged come back after 1, 3, 7 and 14 days. Pass one when it is due to move it on;
          miss it and it starts again. The schedule is kept on this device.
        </p>
      </header>

      <section aria-labelledby="review-daily">
        <h2 id="review-daily">Daily challenge</h2>
        <DailyCard question={daily} progress={progress} />
      </section>

      <section aria-labelledby="review-due">
        <h2 id="review-due">Due for review ({review.due.length})</h2>
        {review.due.length === 0 ? (
          review.upcoming.length === 0 ? (
            <EmptyState title="Nothing to review yet" action={{ label: 'Browse questions', href: '#/library' }}>
              Nothing to review yet. Questions you miss or flag will appear here.
            </EmptyState>
          ) : (
            <p className="empty">Nothing is due today. Your next review is below.</p>
          )
        ) : (
          <ul className="review-list">{review.due.map(row)}</ul>
        )}
      </section>

      {review.upcoming.length > 0 && (
        <section aria-labelledby="review-next">
          <h2 id="review-next">Coming up ({review.upcoming.length})</h2>
          <ul className="review-list">{review.upcoming.slice(0, UPCOMING_SHOWN).map(row)}</ul>
          {review.upcoming.length > UPCOMING_SHOWN && (
            <p className="muted">And {review.upcoming.length - UPCOMING_SHOWN} more later.</p>
          )}
        </section>
      )}
    </div>
  );
}

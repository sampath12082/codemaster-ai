import { useMemo } from 'react';
import { formatLabel } from '../quiz';
import { ProgressRing } from '../components/ProgressRing';
import { StatusBadge } from '../components/StatusBadge';
import { questionHref } from '../navigation';
import { STATUS_LABEL, statusOf } from '../progress';
import { continueQuestion, findTrack, indexById, trackProgress, trackQuestions } from '../tracks';
import { useSummaries } from '../useSummaries';
import { useTracksAndProgress } from '../useTracks';
import '../tracks.css';

/** One track: its questions in order and a Continue button for the first one not yet solved. */
export function TrackPage({ id }: { id: string }) {
  const { questions, error } = useSummaries();
  const { tracks, progress, failed } = useTracksAndProgress();

  const view = useMemo(() => {
    if (!questions || !tracks) return null;
    const track = findTrack(tracks, id);
    if (!track) return { track: null, items: [] };
    return { track, items: trackQuestions(track, indexById(questions)) };
  }, [questions, tracks, id]);

  if ((failed || error) && !view) return <p role="alert" className="error">Could not load this track: {error ?? 'try again'}</p>;
  if (!view) return <p>Loading track…</p>;
  if (!view.track || view.items.length === 0) {
    return (
      <div className="tracks">
        <p><a href="#/tracks" className="back">← All tracks</a></p>
        <h1>Track not found</h1>
        <p className="muted">This track does not exist or has no questions yet.</p>
      </div>
    );
  }

  const { track, items } = view;
  const stats = trackProgress(items, progress);
  const next = continueQuestion(items, progress);
  const started = stats.solved + stats.attempted > 0;

  return (
    <div className="tracks">
      <p><a href="#/tracks" className="back">← All tracks</a></p>
      <header className="track-head">
        <ProgressRing solved={stats.solved} attempted={stats.attempted} total={stats.total} size={72} />
        <div>
          <h1>{track.title}</h1>
          <p className="muted">{track.area} · {stats.solved} of {stats.total} solved</p>
        </div>
        {next ? (
          <a className="button track-continue" href={questionHref(next.id, track.id)}>
            {started ? 'Continue' : 'Start'}: {next.title}
          </a>
        ) : (
          <p className="track-done" role="status">All solved. Well done.</p>
        )}
      </header>
      <ol className="track-list" aria-label={`Questions in ${track.title}`}>
        {items.map((q, index) => {
          const status = statusOf(progress, q.id);
          return (
            <li key={q.id}>
              <a
                className={`track-row ${status}`}
                href={questionHref(q.id, track.id)}
                aria-label={`${index + 1}. ${q.title}, ${q.difficulty.toLowerCase()}, ${STATUS_LABEL[status]}`}
              >
                <span className="track-num" aria-hidden="true">{index + 1}</span>
                <span className="track-row-title" aria-hidden="true">{q.title}</span>
                <span className={`pill ${q.difficulty.toLowerCase()}`} aria-hidden="true">{q.difficulty.toLowerCase()}</span>
                <span className="time-limit" aria-hidden="true">{formatLabel(q)}</span>
                <span aria-hidden="true"><StatusBadge status={status} /></span>
              </a>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

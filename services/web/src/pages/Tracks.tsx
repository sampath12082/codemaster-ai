import { useMemo } from 'react';
import { signedInEmail } from '../api';
import { techLabel } from '../components/QuestionCard';
import { ProgressRing } from '../components/ProgressRing';
import { loadOnboarding, pathById } from '../paths';
import { groupByTechnology, indexById, trackHref, trackProgress, trackQuestions } from '../tracks';
import { useSummaries } from '../useSummaries';
import { useTracksAndProgress } from '../useTracks';
import { RowSkeletons, SkeletonRegion } from '../components/Skeleton';
import '../tracks.css';

/** All tracks, grouped by technology, each with a progress ring. The learner's chosen path comes first. */
export function Tracks() {
  const { questions, error } = useSummaries();
  const { tracks, progress, failed } = useTracksAndProgress();

  const groups = useMemo(() => {
    if (!questions || !tracks) return null;
    const byId = indexById(questions);
    const itemsOf = new Map(tracks.map((track) => [track.id, trackQuestions(track, byId)]));
    const present = tracks.filter((track) => (itemsOf.get(track.id) ?? []).length > 0);
    const grouped = groupByTechnology(present).map((group) => ({
      technology: group.technology,
      cards: group.tracks.map((track) => ({ track, stats: trackProgress(itemsOf.get(track.id) ?? [], progress) })),
    }));
    const first = pathById(loadOnboarding(signedInEmail())?.path)?.technology;
    return first ? [...grouped].sort((a, b) => Number(b.technology === first) - Number(a.technology === first)) : grouped;
  }, [questions, tracks, progress]);

  if ((failed || error) && !groups) return <p role="alert" className="error">Could not load tracks: {error ?? 'try again'}</p>;
  if (!groups) {
    return (
      <SkeletonRegion label="Loading tracks…" className="tracks">
        <span className="skeleton title" />
        <ul className="track-grid"><RowSkeletons count={9} /></ul>
      </SkeletonRegion>
    );
  }

  return (
    <div className="tracks">
      <header>
        <h1>Tracks</h1>
        <p className="muted">
          Each track is one topic from the concept map, easiest question first. Pick one and keep going, or{' '}
          <a href="#/library">browse all questions</a>.
        </p>
      </header>
      {groups.map((group) => (
        <section key={group.technology} aria-labelledby={`tech-${group.technology}`}>
          <h2 id={`tech-${group.technology}`}>{techLabel(group.technology)}</h2>
          <ul className="track-grid">
            {group.cards.map(({ track, stats }) => (
              <li key={track.id}>
                <a className="track-card" href={trackHref(track.id)}>
                  <ProgressRing solved={stats.solved} attempted={stats.attempted} total={stats.total} size={76} />
                  <span className="track-text">
                    <span className="track-title">{track.title}</span>
                    <span className="track-meta">{track.area} · {stats.solved} of {stats.total} solved</span>
                    {(stats.solved > 0 || stats.attempted > 0) && stats.solved < stats.total && (
                      <span className="track-continue-badge">Continue <span aria-hidden="true">&rarr;</span></span>
                    )}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

import { useMemo } from 'react';
import { signedInEmail } from '../api';
import { copy } from '../copy';
import { Icon } from '../components/Icon';
import { loadOnboarding, pathById } from '../paths';
import { groupByDomain, indexById, trackHref, trackProgress, trackQuestions, type TrackProgress } from '../tracks';
import { useSummaries } from '../useSummaries';
import { useTracksAndProgress } from '../useTracks';
import { RowSkeletons, SkeletonRegion } from '../components/Skeleton';
import '../tracks.css';

/** A stacked bar: solved (teal) then attempted (ember) out of the track's total, with the fraction in monospace. */
export function TrackBar({ stats, label }: { stats: TrackProgress; label: string }) {
  const pct = (n: number) => (stats.total > 0 ? Math.min(100, (n / stats.total) * 100) : 0);
  return (
    <span className="track-bar-wrap">
      <span className="track-bar" role="img" aria-label={label}>
        <span className="track-bar-solved" style={{ width: `${pct(stats.solved)}%` }} />
        <span className="track-bar-attempted" style={{ width: `${pct(stats.attempted)}%` }} />
      </span>
      <span className="track-fraction mono" aria-hidden="true">{copy.tracks.fraction(stats.solved, stats.total)}</span>
    </span>
  );
}

/** All tracks, grouped by domain (a colour rule each), with stacked progress bars. The learner's chosen path comes first. */
export function Tracks() {
  const { questions, error } = useSummaries();
  const { tracks, progress, failed } = useTracksAndProgress();

  const groups = useMemo(() => {
    if (!questions || !tracks) return null;
    const byId = indexById(questions);
    const itemsOf = new Map(tracks.map((track) => [track.id, trackQuestions(track, byId)]));
    const present = tracks.filter((track) => (itemsOf.get(track.id) ?? []).length > 0);
    const grouped = groupByDomain(present).map((group) => ({
      domain: group.domain,
      cards: group.tracks.map((track) => ({ track, stats: trackProgress(itemsOf.get(track.id) ?? [], progress) })),
    }));
    // The path chosen at first run puts its own domains first, keeping the fixed order otherwise.
    const first = pathById(loadOnboarding(signedInEmail())?.path)?.technology;
    const hasFirst = (g: (typeof grouped)[number]) => g.cards.some((c) => c.track.technology === first);
    return first ? [...grouped].sort((a, b) => Number(hasFirst(b)) - Number(hasFirst(a))) : grouped;
  }, [questions, tracks, progress]);

  if ((failed || error) && !groups) return <p role="alert" className="error">{copy.tracks.loadError(error ?? 'try again')}</p>;
  if (!groups) {
    return (
      <SkeletonRegion label={copy.tracks.loading} className="tracks">
        <span className="skeleton title" />
        <ul className="track-grid"><RowSkeletons count={9} /></ul>
      </SkeletonRegion>
    );
  }

  return (
    <div className="tracks">
      <header>
        <h1>{copy.tracks.title}</h1>
        <p className="muted">
          {copy.tracks.blurb} <a href="#/library">{copy.tracks.browseAll}</a>.
        </p>
      </header>
      {groups.map(({ domain, cards }) => {
        const solved = cards.reduce((n, c) => n + c.stats.solved, 0);
        const total = cards.reduce((n, c) => n + c.stats.total, 0);
        return (
          <section key={domain.id} className="domain" style={{ ['--domain' as string]: domain.color }} aria-labelledby={`domain-${domain.id}`}>
            <h2 id={`domain-${domain.id}`} className="domain-title">
              <span>{domain.label}</span>
              <span className="mono domain-total">{copy.tracks.fraction(solved, total)}</span>
            </h2>
            <ul className="track-grid">
              {cards.map(({ track, stats }) => {
                const started = stats.solved > 0 || stats.attempted > 0;
                return (
                  <li key={track.id}>
                    <a className="track-card" href={trackHref(track.id)}>
                      <span className="track-text">
                        <span className="track-title">{track.title}</span>
                        <span className="track-meta">{track.area}</span>
                      </span>
                      <TrackBar stats={stats} label={copy.tracks.progressLabel(track.title, stats.solved, stats.total)} />
                      {started && stats.solved < stats.total && (
                        <span className="track-continue-badge">{copy.tracks.continue} <Icon name="arrow" size={14} /></span>
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

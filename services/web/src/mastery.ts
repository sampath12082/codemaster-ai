import { statusOf, type ProgressMap } from './progress';
import { trackProgress, trackQuestions, type Track } from './tracks';
import type { QuestionSummary } from './types';

// Mastery by concept, from the generated tracks. A track is one subtopic of a concept map; its area is the domain
// of that map (for example "JVM"). The same question can sit in more than one track, so an area counts each of its
// questions once.

export interface TrackMastery {
  track: Track;
  solved: number;
  attempted: number;
  total: number;
}

export interface AreaMastery {
  technology: string;
  area: string;
  solved: number;
  attempted: number;
  total: number;
  tracks: number;
}

/** Progress for every track that has at least one question in the learner's list. */
export function trackMasteries(tracks: Track[], questions: QuestionSummary[], progress: ProgressMap): TrackMastery[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const rows: TrackMastery[] = [];
  for (const track of tracks) {
    const items = trackQuestions(track, byId);
    if (items.length === 0) continue;
    rows.push({ track, ...trackProgress(items, progress) });
  }
  return rows;
}

/** One row per technology and area, in the order the tracks list them. Each question is counted once per area. */
export function areaMasteries(tracks: Track[], questions: QuestionSummary[], progress: ProgressMap): AreaMastery[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const groups = new Map<string, { technology: string; area: string; ids: Set<string>; tracks: number }>();
  for (const track of tracks) {
    const items = trackQuestions(track, byId);
    if (items.length === 0) continue;
    const key = `${track.technology}\u0000${track.area}`;
    const group = groups.get(key) ?? { technology: track.technology, area: track.area, ids: new Set<string>(), tracks: 0 };
    group.tracks += 1;
    for (const q of items) group.ids.add(q.id);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    let solved = 0;
    let attempted = 0;
    for (const id of group.ids) {
      const status = statusOf(progress, id);
      if (status === 'solved') solved += 1;
      else if (status === 'attempted') attempted += 1;
    }
    return { technology: group.technology, area: group.area, solved, attempted, total: group.ids.size, tracks: group.tracks };
  });
}

/**
 * Tracks the learner has started and is not doing well in: some questions tried, not all solved. The ones with the
 * largest share of tried-but-unsolved questions come first, then the ones with more of them, then by title.
 */
export function weakTracks(rows: TrackMastery[], limit: number): TrackMastery[] {
  const share = (r: TrackMastery) => r.attempted / (r.solved + r.attempted);
  return rows
    .filter((r) => r.attempted > 0 && r.solved < r.total)
    .sort((a, b) => share(b) - share(a) || b.attempted - a.attempted || a.track.title.localeCompare(b.track.title))
    .slice(0, limit);
}

/** Percent solved, rounded down so 100 means finished. */
export function percentSolved(row: { solved: number; total: number }): number {
  return row.total === 0 ? 0 : Math.floor((row.solved / row.total) * 100);
}

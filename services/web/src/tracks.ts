import { statusOf, type ProgressMap } from './progress';
import type { QuestionSummary } from './types';

/**
 * A track is a list of questions about one subtopic of a concept map, easiest first. The list is generated from
 * coverage/*.yml and the concept tags in content/ by scripts/generate-tracks.py and committed as
 * tracks.generated.json. It is fetched as its own chunk, only when a page needs it.
 */
export interface Track {
  id: string;
  technology: string;
  title: string;
  /** The domain of the concept map, such as "JVM". */
  area: string;
  questions: string[];
}

export interface TrackProgress {
  solved: number;
  attempted: number;
  total: number;
}

let loading: Promise<Track[]> | null = null;

/** The generated track list. Loaded once per page load. */
export function loadTracks(): Promise<Track[]> {
  if (!loading) {
    loading = import('./tracks.generated.json').then((m) => (m.default as { tracks: Track[] }).tracks);
    loading.catch(() => {
      loading = null; // a failed fetch can be tried again
    });
  }
  return loading;
}

/** The track's questions that exist in the learner's list now, in track order. */
export function trackQuestions(track: Track, byId: ReadonlyMap<string, QuestionSummary>): QuestionSummary[] {
  const found: QuestionSummary[] = [];
  for (const id of track.questions) {
    const q = byId.get(id);
    if (q) found.push(q);
  }
  return found;
}

export function indexById(questions: QuestionSummary[]): Map<string, QuestionSummary> {
  return new Map(questions.map((q) => [q.id, q]));
}

export function trackProgress(questions: QuestionSummary[], progress: ProgressMap): TrackProgress {
  let solved = 0;
  let attempted = 0;
  for (const q of questions) {
    const status = statusOf(progress, q.id);
    if (status === 'solved') solved += 1;
    else if (status === 'attempted') attempted += 1;
  }
  return { solved, attempted, total: questions.length };
}

/** What "Continue" opens: the first question not yet solved (an attempted one counts), else null when all are solved. */
export function continueQuestion(questions: QuestionSummary[], progress: ProgressMap): QuestionSummary | null {
  return questions.find((q) => statusOf(progress, q.id) !== 'solved') ?? null;
}

export function findTrack(tracks: Track[], id: string | null | undefined): Track | null {
  if (!id) return null;
  return tracks.find((t) => t.id === id) ?? null;
}

/** Groups tracks by technology, keeping the order of the list. */
export function groupByTechnology(tracks: Track[]): { technology: string; tracks: Track[] }[] {
  const groups: { technology: string; tracks: Track[] }[] = [];
  for (const t of tracks) {
    let group = groups.find((g) => g.technology === t.technology);
    if (!group) {
      group = { technology: t.technology, tracks: [] };
      groups.push(group);
    }
    group.tracks.push(t);
  }
  return groups;
}

export function trackHref(id: string): string {
  return `#/tracks/${encodeURIComponent(id)}`;
}

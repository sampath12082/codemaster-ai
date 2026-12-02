import { useEffect, useState } from 'react';
import { api } from './api';
import type { ProgressMap } from './progress';
import { loadTracks, type Track } from './tracks';

/** The generated tracks (fetched as their own chunk) and the learner's progress. Progress is an extra: empty until loaded. */
export function useTracksAndProgress(): { tracks: Track[] | null; progress: ProgressMap; failed: boolean } {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadTracks()
      .then((t) => live && setTracks(t))
      .catch(() => live && setFailed(true));
    api.progress().then((d) => live && setProgress(d.questions ?? {})).catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  return { tracks, progress, failed };
}

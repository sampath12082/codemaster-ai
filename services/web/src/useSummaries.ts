import { useEffect, useState } from 'react';
import { ApiError } from './api';
import { cachedSummaries, refreshSummaries } from './summaries';
import type { QuestionSummary } from './types';

/**
 * The light question list. The last copy is shown at once (no empty state on a repeat visit) and the server is
 * asked in the background. `stale` is true when the list shown is the saved copy and the refresh failed.
 */
export function useSummaries(): { questions: QuestionSummary[] | null; error: string | null; stale: boolean } {
  const [questions, setQuestions] = useState<QuestionSummary[] | null>(() => cachedSummaries());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    refreshSummaries()
      .then((items) => {
        if (!live) return;
        setQuestions(items);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!live) return;
        if (err instanceof ApiError && err.status === 401) window.location.hash = '#/login';
        setError((err as Error).message);
      });
    return () => {
      live = false;
    };
  }, []);

  return { questions, error, stale: error !== null && questions !== null };
}

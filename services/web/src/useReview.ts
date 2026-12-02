import { useEffect, useMemo, useState } from 'react';
import { signedInEmail } from './api';
import { loadDaily, resolveDaily, storeDaily } from './daily';
import { loadFlags } from './flags';
import { loadOnboarding, pathById } from './paths';
import type { ProgressMap } from './progress';
import { dueReviews, loadReview, storeReview, syncReview, todayKey, upcomingReviews, type ReviewState, type Scheduled } from './review';
import type { QuestionSummary } from './types';

export interface ReviewView {
  state: ReviewState;
  today: string;
  due: Scheduled[];
  upcoming: Scheduled[];
}

/**
 * The learner's review queue for today. It is brought in step with the progress once the progress has loaded
 * (`ready`), and kept on this device. Until then it shows what was saved last time.
 */
export function useReview(questions: QuestionSummary[] | null, progress: ProgressMap, ready: boolean): ReviewView {
  const learner = signedInEmail();
  const [state, setState] = useState<ReviewState>(() => loadReview(learner));
  const today = todayKey();

  useEffect(() => {
    if (!questions || !ready) return;
    const synced = syncReview(loadReview(learner), questions.map((q) => q.id), progress, loadFlags(learner), todayKey());
    storeReview(learner, synced);
    setState(synced);
  }, [questions, progress, ready, learner]);

  return useMemo(
    () => ({ state, today, due: dueReviews(state, today), upcoming: upcomingReviews(state, today) }),
    [state, today],
  );
}

/** Today's challenge: the same question all day, from the learner's chosen path when there is one. */
export function useDaily(questions: QuestionSummary[] | null, progress: ProgressMap, ready: boolean): QuestionSummary | null {
  const learner = signedInEmail();
  const view = useMemo(() => {
    if (!questions || !ready) return null;
    const technology = pathById(loadOnboarding(learner)?.path)?.technology ?? null;
    return resolveDaily(loadDaily(learner), todayKey(), questions, progress, technology);
  }, [questions, progress, ready, learner]);

  useEffect(() => {
    if (view?.keep) storeDaily(learner, view.keep);
  }, [view, learner]);

  return view?.question ?? null;
}

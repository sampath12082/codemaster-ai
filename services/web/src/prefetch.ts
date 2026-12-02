import { api } from './api';
import type { Question } from './types';

// Full questions fetched ahead of need: the next question in the learner's list, while they work on this one.
// Each fetch can be cancelled, and the whole set is cancelled when the learner leaves the question page.
const pending = new Map<string, { controller: AbortController; result: Promise<Question | null> }>();

export function prefetchQuestion(id: string): void {
  if (pending.has(id)) return;
  const controller = new AbortController();
  const result = api.question(id, controller.signal).catch(() => null);
  pending.set(id, { controller, result });
}

/** The prefetched question for this id, used at most once. Resolves to null when the fetch failed or was cancelled. */
export function takePrefetched(id: string): Promise<Question | null> | null {
  const entry = pending.get(id);
  if (!entry) return null;
  pending.delete(id);
  return entry.result;
}

/**
 * Cancels the prefetches that have not been used, except the one for `keep` (the question the learner is moving
 * to, which is the one thing worth finishing). Called when the question page closes.
 */
export function cancelPrefetches(keep?: string): void {
  for (const [id, entry] of pending) {
    if (id === keep) continue;
    entry.controller.abort();
    pending.delete(id);
  }
}

/** Runs work when the browser is idle (or after a short wait where idle callbacks are missing). Returns a cancel. */
export function whenIdle(work: () => void): () => void {
  const canWaitForIdle = typeof window.requestIdleCallback === 'function';
  if (canWaitForIdle) {
    const handle = window.requestIdleCallback(work, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(work, 1000);
  return () => window.clearTimeout(handle);
}

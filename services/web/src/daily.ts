import { isRecord, learnerKey, readJson, writeJson, type Store } from './learnerStorage';
import { statusOf, type ProgressMap } from './progress';
import type { QuestionSummary } from './types';

// The daily challenge: one question per day, the same for a given date. It is an unsolved question, taken from the
// learner's chosen path when there is one. The pick is kept for the day, so solving it does not change what the
// page shows for the rest of the day.

export interface Daily {
  date: string;
  id: string;
}

/** FNV-1a, 32 bit: a small stable hash, so the same day always gives the same number. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * The challenge for a day. The pool is the unsolved questions of the path's technology, or every unsolved question
 * when the path has none left (or there is no path), or null when everything is solved. The pool is sorted by id, so
 * the pick does not depend on the order of the list.
 */
export function pickDaily(day: string, questions: QuestionSummary[], progress: ProgressMap, technology: string | null): QuestionSummary | null {
  const unsolved = questions.filter((q) => statusOf(progress, q.id) !== 'solved');
  const onPath = technology ? unsolved.filter((q) => q.technology === technology) : [];
  const pool = (onPath.length > 0 ? onPath : unsolved).slice().sort((a, b) => a.id.localeCompare(b.id));
  return pool.length === 0 ? null : pool[hashString(day) % pool.length];
}

export interface DailyView {
  question: QuestionSummary | null;
  /** The value to keep for the day, when it changed. */
  keep: Daily | null;
}

/**
 * Today's challenge: the one kept for today if that question still exists and still fits the learner's path (a path
 * chosen later in the day replaces a pick from another technology), otherwise a fresh pick.
 */
export function resolveDaily(kept: Daily | null, day: string, questions: QuestionSummary[], progress: ProgressMap, technology: string | null): DailyView {
  if (kept && kept.date === day) {
    const same = questions.find((q) => q.id === kept.id);
    const fits = !technology || same?.technology === technology || !questions.some((q) => q.technology === technology && statusOf(progress, q.id) !== 'solved');
    if (same && fits) return { question: same, keep: null };
  }
  const pick = pickDaily(day, questions, progress, technology);
  return { question: pick, keep: pick ? { date: day, id: pick.id } : null };
}

export function dailyKey(learner: string | null): string {
  return learnerKey('daily', learner);
}

export function parseDaily(value: unknown): Daily | null {
  if (!isRecord(value) || typeof value.date !== 'string' || typeof value.id !== 'string' || value.id === '') return null;
  return { date: value.date, id: value.id };
}

export function loadDaily(learner: string | null, store?: Store | null): Daily | null {
  return parseDaily(readJson(dailyKey(learner), store));
}

export function storeDaily(learner: string | null, daily: Daily, store?: Store | null): void {
  writeJson(dailyKey(learner), daily, store);
}

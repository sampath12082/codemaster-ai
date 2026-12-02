import { isRecord, learnerKey, readJson, writeJson, type Store } from './learnerStorage';
import type { ProgressMap } from './progress';

// Spaced review of the questions a learner missed or flagged. A question comes back after 1 day, then 3, 7 and 14
// days. Passing it when it is due moves it to the next gap; the last pass retires it. Missing it starts again at
// 1 day. All dates are local calendar days written as YYYY-MM-DD, and every function takes "today" as an argument,
// so the schedule is pure and the tests need no clock. The schedule is kept per learner on this device only.

/** Days to wait before each review. The index is the stage of an item. */
export const INTERVALS = [1, 3, 7, 14] as const;

export type ReviewReason = 'failed' | 'flagged';

export interface ReviewItem {
  /** 0 to INTERVALS.length - 1: how many reviews were passed. */
  stage: number;
  /** The day the next review is due. */
  due: string;
  reason: ReviewReason;
  /** The day the question joined the queue. */
  added: string;
}

export interface ReviewState {
  items: Record<string, ReviewItem>;
  /** Questions that passed their last review. They do not come back unless missed again. */
  graduated: string[];
}

export const EMPTY_REVIEW: ReviewState = { items: {}, graduated: [] };

export function reviewKey(learner: string | null): string {
  return learnerKey('review', learner);
}

// ---- Calendar days ----

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** The local calendar day of a moment, as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey(now: Date = new Date()): string {
  return dayKey(now);
}

/** The local day of an ISO timestamp from the server, or null when it cannot be read. */
export function dayOfTimestamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dayKey(date);
}

/** A day plus a number of days (negative goes back). Works on the calendar, so daylight saving never shifts it. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const moved = new Date(Date.UTC(y, m - 1, d + days));
  return `${moved.getUTCFullYear()}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`;
}

/** Whole days from one day to another (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// ---- Scheduling ----

/** The result of a submission or a self-check for one question. */
export function recordResult(state: ReviewState, id: string, passed: boolean, today: string): ReviewState {
  const item = state.items[id];
  if (!passed) {
    // A miss starts again at the first gap. A question missed again also leaves the retired list.
    return {
      items: { ...state.items, [id]: { stage: 0, due: addDays(today, INTERVALS[0]), reason: 'failed', added: item?.added ?? today } },
      graduated: state.graduated.filter((g) => g !== id),
    };
  }
  // A pass counts as a review only when the question is due. Passing it early or twice in a day changes nothing.
  if (!item || item.due > today) return state;
  const stage = item.stage + 1;
  const { [id]: _removed, ...rest } = state.items;
  void _removed;
  if (stage >= INTERVALS.length) return { items: rest, graduated: [...new Set([...state.graduated, id])] };
  return { items: { ...rest, [id]: { ...item, stage, due: addDays(today, INTERVALS[stage]) } }, graduated: state.graduated };
}

/**
 * Brings the queue in step with the learner's progress and flags: questions missed (tried, not solved) or flagged
 * join it, questions that no longer exist leave it, and a flagged question the learner has un-flagged leaves it.
 * A missed question that was already tried joins as due one day after its last attempt.
 */
export function syncReview(
  state: ReviewState,
  questionIds: Iterable<string>,
  progress: ProgressMap,
  flags: ReadonlySet<string>,
  today: string,
): ReviewState {
  const known = new Set(questionIds);
  const items: Record<string, ReviewItem> = {};
  for (const [id, item] of Object.entries(state.items)) {
    if (!known.has(id)) continue;
    if (item.reason === 'flagged' && !flags.has(id)) continue;
    items[id] = item;
  }
  const graduated = new Set(state.graduated.filter((id) => known.has(id)));
  for (const id of known) {
    if (items[id] || graduated.has(id)) continue;
    const entry = progress[id];
    if (entry && !entry.solved) {
      const last = dayOfTimestamp(entry.lastAttemptAt) ?? today;
      items[id] = { stage: 0, due: addDays(last, INTERVALS[0]), reason: 'failed', added: last };
    } else if (flags.has(id)) {
      items[id] = { stage: 0, due: addDays(today, INTERVALS[0]), reason: 'flagged', added: today };
    }
  }
  return { items, graduated: [...graduated] };
}

export interface Scheduled {
  id: string;
  item: ReviewItem;
}

function sorted(list: Scheduled[]): Scheduled[] {
  return list.sort((a, b) => (a.item.due === b.item.due ? a.id.localeCompare(b.id) : a.item.due.localeCompare(b.item.due)));
}

/** Questions due today or overdue, the longest overdue first. */
export function dueReviews(state: ReviewState, today: string): Scheduled[] {
  return sorted(Object.entries(state.items).filter(([, item]) => item.due <= today).map(([id, item]) => ({ id, item })));
}

/** Questions scheduled after today, the soonest first. */
export function upcomingReviews(state: ReviewState, today: string): Scheduled[] {
  return sorted(Object.entries(state.items).filter(([, item]) => item.due > today).map(([id, item]) => ({ id, item })));
}

/** "Due today", "Overdue by 2 days", "Due tomorrow", "Due in 5 days". */
export function dueLabel(due: string, today: string): string {
  const days = daysBetween(today, due);
  if (days === 0) return 'Due today';
  if (days === -1) return 'Overdue by 1 day';
  if (days < 0) return `Overdue by ${-days} days`;
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days`;
}

// ---- Storage ----

/** Reads a stored value. Entries of the wrong shape are dropped one by one. */
export function parseReview(value: unknown): ReviewState {
  if (!isRecord(value)) return { items: {}, graduated: [] };
  const items: Record<string, ReviewItem> = {};
  if (isRecord(value.items)) {
    for (const [id, raw] of Object.entries(value.items)) {
      if (!isRecord(raw)) continue;
      const { stage, due, reason, added } = raw;
      if (typeof stage !== 'number' || !Number.isInteger(stage) || stage < 0 || stage >= INTERVALS.length) continue;
      if (typeof due !== 'string' || !DAY.test(due)) continue;
      if (reason !== 'failed' && reason !== 'flagged') continue;
      items[id] = { stage, due, reason, added: typeof added === 'string' && DAY.test(added) ? added : due };
    }
  }
  const graduated = Array.isArray(value.graduated) ? value.graduated.filter((id): id is string => typeof id === 'string' && id !== '') : [];
  return { items, graduated };
}

export function loadReview(learner: string | null, store?: Store | null): ReviewState {
  return parseReview(readJson(reviewKey(learner), store));
}

export function storeReview(learner: string | null, state: ReviewState, store?: Store | null): void {
  writeJson(reviewKey(learner), state, store);
}

/** Records a graded result for the learner on this device. Called when a submission or self-check is graded. */
export function reviewResult(learner: string | null, id: string, passed: boolean, now: Date = new Date()): void {
  const before = loadReview(learner);
  const after = recordResult(before, id, passed, todayKey(now));
  if (after !== before) storeReview(learner, after);
}

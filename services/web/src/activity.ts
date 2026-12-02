import { isRecord, learnerKey, readJson, writeJson, type Store } from './learnerStorage';
import type { ProgressMap } from './progress';
import { addDays, dayOfTimestamp, daysBetween } from './review';

// The activity calendar: submissions per day over the last 12 weeks. The progress API gives, for each question, the
// time of its last attempt and of its first solve, so those days are known. It does not keep every attempt, so this
// device also keeps a small log of the days the learner submitted (a count per day). The calendar shows the larger
// of the two for each day. Both are an honest minimum, not a full history.

export const WEEKS = 12;
/** Days older than this are dropped from the local log. */
const KEEP_DAYS = 7 * WEEKS + 14;

export type DayCounts = Record<string, number>;

export function activityKey(learner: string | null): string {
  return learnerKey('activity', learner);
}

/**
 * Days with activity from the server's progress: each question counts one event on the day of its last attempt and
 * one on the day it was first solved (a single event when both fall on the same day).
 */
export function countsFromProgress(progress: ProgressMap): DayCounts {
  const counts: DayCounts = {};
  const add = (day: string | null) => {
    if (day) counts[day] = (counts[day] ?? 0) + 1;
  };
  for (const entry of Object.values(progress)) {
    const attempt = dayOfTimestamp(entry.lastAttemptAt);
    const solve = dayOfTimestamp(entry.firstSolvedAt);
    add(attempt);
    if (solve && solve !== attempt) add(solve);
  }
  return counts;
}

/** The larger count for each day. */
export function mergeCounts(a: DayCounts, b: DayCounts): DayCounts {
  const merged: DayCounts = { ...a };
  for (const [day, n] of Object.entries(b)) merged[day] = Math.max(merged[day] ?? 0, n);
  return merged;
}

/** A new log with one more submission on the day. Days older than the calendar are dropped. */
export function recordActivity(log: DayCounts, day: string): DayCounts {
  const next: DayCounts = {};
  for (const [d, n] of Object.entries(log)) if (daysBetween(d, day) <= KEEP_DAYS) next[d] = n;
  next[day] = (next[day] ?? 0) + 1;
  return next;
}

export function parseActivity(value: unknown): DayCounts {
  const counts: DayCounts = {};
  if (!isRecord(value)) return counts;
  for (const [day, n] of Object.entries(value)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && typeof n === 'number' && Number.isInteger(n) && n > 0) counts[day] = n;
  }
  return counts;
}

export function loadActivity(learner: string | null, store?: Store | null): DayCounts {
  return parseActivity(readJson(activityKey(learner), store));
}

export function storeActivity(learner: string | null, log: DayCounts, store?: Store | null): void {
  writeJson(activityKey(learner), log, store);
}

/** Adds one submission to this learner's log on this device. */
export function logSubmission(learner: string | null, day: string): void {
  storeActivity(learner, recordActivity(loadActivity(learner), day));
}

// ---- The calendar grid ----

export interface CalendarDay {
  day: string;
  count: number;
  /** 0 for none, 1 to 4 for more. */
  level: number;
  /** A day after today, drawn empty. */
  future: boolean;
}

/** 0 for none; 1, 2, 3 to 4, and 5 or more. */
export function levelOf(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  return count <= 4 ? 3 : 4;
}

/** The Monday of the week the day falls in. */
export function mondayOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 is Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/**
 * The calendar: `weeks` columns of 7 days, Monday first, the last column holding today. The list runs column by
 * column (week 1 Monday to Sunday, then week 2, and so on).
 */
export function buildCalendar(counts: DayCounts, today: string, weeks: number = WEEKS): CalendarDay[] {
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  const days: CalendarDay[] = [];
  for (let i = 0; i < weeks * 7; i += 1) {
    const day = addDays(start, i);
    const future = day > today;
    const count = future ? 0 : counts[day] ?? 0;
    days.push({ day, count, level: levelOf(count), future });
  }
  return days;
}

export interface CalendarSummary {
  activeDays: number;
  submissions: number;
}

export function summarize(days: CalendarDay[]): CalendarSummary {
  return { activeDays: days.filter((d) => d.count > 0).length, submissions: days.reduce((sum, d) => sum + d.count, 0) };
}

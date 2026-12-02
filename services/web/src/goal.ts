import { learnerKey, readJson, writeJson, type Store } from './learnerStorage';
import type { ProgressMap } from './progress';
import { addDays, dayOfTimestamp } from './review';
import { mondayOf } from './activity';

// The weekly goal: how many questions the learner wants to solve in a week (Monday to Sunday). The goal is kept on
// this device. Progress towards it comes from the server: questions first solved this week.

/** The choices offered. 0 means no goal. */
export const GOAL_OPTIONS = [0, 3, 5, 10, 15, 20] as const;
export const MAX_GOAL = 50;

export function goalKey(learner: string | null): string {
  return learnerKey('goal', learner);
}

/** A stored value as a goal: a whole number from 1 to MAX_GOAL, otherwise 0 (no goal). */
export function parseGoal(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_GOAL ? value : 0;
}

export function loadGoal(learner: string | null, store?: Store | null): number {
  return parseGoal(readJson(goalKey(learner), store));
}

export function storeGoal(learner: string | null, goal: number, store?: Store | null): void {
  writeJson(goalKey(learner), parseGoal(goal), store);
}

/** The first and last day (Monday and Sunday) of the week that holds the day. */
export function weekOf(day: string): { start: string; end: string } {
  const start = mondayOf(day);
  return { start, end: addDays(start, 6) };
}

/** Questions first solved in the week that holds `today`. */
export function solvedThisWeek(progress: ProgressMap, today: string): number {
  const { start, end } = weekOf(today);
  let count = 0;
  for (const entry of Object.values(progress)) {
    const day = dayOfTimestamp(entry.firstSolvedAt);
    if (day && day >= start && day <= end) count += 1;
  }
  return count;
}

export interface GoalStatus {
  goal: number;
  solved: number;
  remaining: number;
  reached: boolean;
}

export function goalStatus(goal: number, solved: number): GoalStatus {
  return { goal, solved, remaining: Math.max(0, goal - solved), reached: goal > 0 && solved >= goal };
}

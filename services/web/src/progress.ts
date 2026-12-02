import type { QuestionProgress, QuestionSummary } from './types';

export type ProgressMap = Record<string, QuestionProgress>;
export type Status = 'solved' | 'attempted' | 'todo';

export const STATUS_LABEL: Record<Status, string> = { solved: 'Solved', attempted: 'Attempted', todo: 'Not tried' };

export function statusOf(progress: ProgressMap, id: string): Status {
  const entry = progress[id];
  if (!entry) return 'todo';
  return entry.solved ? 'solved' : 'attempted';
}

export interface Tally {
  key: string;
  solved: number;
  attempted: number; // tried and not yet solved
  total: number;
}

// Counts per group, over the questions that exist now. History for removed questions is not counted.
export function tally(questions: QuestionSummary[], progress: ProgressMap, groupOf: (q: QuestionSummary) => string): Tally[] {
  const groups = new Map<string, Tally>();
  for (const q of questions) {
    const key = groupOf(q);
    const group = groups.get(key) ?? { key, solved: 0, attempted: 0, total: 0 };
    group.total += 1;
    const status = statusOf(progress, q.id);
    if (status === 'solved') group.solved += 1;
    if (status === 'attempted') group.attempted += 1;
    groups.set(key, group);
  }
  return [...groups.values()];
}

export interface Recent {
  question: QuestionSummary;
  progress: QuestionProgress;
}

// The latest submissions first.
export function recent(questions: QuestionSummary[], progress: ProgressMap, limit: number): Recent[] {
  return questions
    .filter((q) => progress[q.id])
    .map((question) => ({ question, progress: progress[question.id] }))
    .sort((a, b) => b.progress.lastAttemptAt.localeCompare(a.progress.lastAttemptAt))
    .slice(0, limit);
}

// What to do next: the latest unsolved attempt, otherwise the first question not yet tried.
export function suggestion(questions: QuestionSummary[], progress: ProgressMap): QuestionSummary | null {
  const unfinished = recent(questions, progress, questions.length).find((r) => !r.progress.solved);
  return unfinished?.question ?? questions.find((q) => !progress[q.id]) ?? null;
}

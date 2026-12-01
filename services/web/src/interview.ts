import type { Question } from './types';

export interface InterviewConfig {
  technology: string;
  difficulty: string; // '' means mixed
  count: number;
  minutesPerQuestion: number;
}

export interface Scored {
  question: Question;
  answered: boolean;
  passed: number;
  failed: number;
  passedAll: boolean;
}

export interface InterviewReport {
  rows: Scored[];
  solved: number;
  total: number;
  score: number; // percent of questions fully solved, rounded
}

// Random sample of published questions for the chosen technology and level, without repeats.
export function pickInterviewSet(
  pool: Question[],
  config: InterviewConfig,
  random: () => number = Math.random,
): Question[] {
  const eligible = pool.filter(
    (q) => q.technology === config.technology && (config.difficulty === '' || q.difficulty === config.difficulty),
  );
  const shuffled = [...eligible];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.max(0, Math.min(config.count, shuffled.length)));
}

export function scoreInterview(rows: Scored[]): InterviewReport {
  const total = rows.length;
  const solved = rows.filter((r) => r.passedAll).length;
  const score = total === 0 ? 0 : Math.round((solved / total) * 100);
  return { rows, solved, total, score };
}

// The starter text shown in the editor for a question. Shared by the problem page and the interview.
export function starterCode(q: Question): string {
  return `${q.signature ?? ''} {\n    // your solution here\n}`;
}

// A question counts as unanswered when its editor is empty or still holds the untouched starter text.
export function isUnanswered(q: Question, code: string): boolean {
  return code.trim() === '' || code === starterCode(q);
}

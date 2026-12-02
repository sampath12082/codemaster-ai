import { starterFor } from './starter';
import { isAnswered, isWritten, quizTypeOf } from './quiz';
import type { QuizAnswer } from './types';
import type { Question, QuestionSummary } from './types';
import { limitSeconds, type ExtraTime } from './timing';

// 'perQuestion': each question has its own limit and closes when it reaches zero.
// 'wholeRound': one budget (the sum of the drawn questions' limits), free movement, auto-submit at zero.
export type Timing = 'perQuestion' | 'wholeRound';

export interface InterviewConfig {
  technology: string;
  difficulty: string; // '' means mixed
  count: number;
  timing: Timing;
  extraTime: ExtraTime;
  // Interview v2 (see interviewPlus.ts). All optional, so a plain setup is unchanged.
  /** Draw from several technologies in turn instead of `technology`. */
  technologies?: string[];
  /** Fill about this many minutes of question time (a preset). `count` is then only a cap. */
  targetMinutes?: number;
  /** Draw only from these question ids (practise my weak areas). */
  focusIds?: string[];
  /** Name shown in the history, for a preset or a weak-area round. */
  label?: string;
}

export interface Scored {
  question: Question;
  answered: boolean;
  passed: number;
  failed: number;
  passedAll: boolean;
  usedSeconds: number;
  limitSeconds: number;
  // Written answers are saved and shown with the model answer, but are not scored automatically.
  written?: boolean;
  modelAnswer?: string;
  // Quiz results: the explanation and correct answers are shown in the summary only.
  explanation?: string;
  correctAnswers?: string[];
}

export interface InterviewReport {
  rows: Scored[];
  solved: number;
  total: number;
  score: number; // percent of questions fully solved, rounded
  usedSeconds: number;
  budgetSeconds: number;
}

export function eligibleQuestions<T extends QuestionSummary>(
  pool: T[],
  config: Pick<InterviewConfig, 'technology' | 'difficulty'>,
): T[] {
  return pool.filter(
    (q) => q.technology === config.technology && (config.difficulty === '' || q.difficulty === config.difficulty),
  );
}

// The questions a resume-based plan chose, in the plan's order. An id the pool no longer has is left out.
export function pickPresetSet<T extends QuestionSummary>(pool: T[], ids: string[]): T[] {
  const byId = new Map(pool.map((q) => [q.id, q]));
  return ids.flatMap((id) => {
    const found = byId.get(id);
    return found ? [found] : [];
  });
}

// Random sample of published questions for the chosen technology and level, without repeats.
export function pickInterviewSet<T extends QuestionSummary>(
  pool: T[],
  config: InterviewConfig,
  random: () => number = Math.random,
): T[] {
  const shuffled = [...eligibleQuestions(pool, config)];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.max(0, Math.min(config.count, shuffled.length)));
}

/**
 * Total time shown on the setup form before the questions are drawn: the smallest and largest totals
 * that the chosen count could produce from the matching questions. Equal when the draw cannot vary.
 */
export function totalTimeRange(pool: QuestionSummary[], config: InterviewConfig): { minSeconds: number; maxSeconds: number; questions: number } {
  const secs = eligibleQuestions(pool, config)
    .map((q) => limitSeconds(q.timeLimitMinutes, config.extraTime))
    .sort((a, b) => a - b);
  const n = Math.min(config.count, secs.length);
  if (n <= 0) return { minSeconds: 0, maxSeconds: 0, questions: 0 };
  const minSeconds = secs.slice(0, n).reduce((a, b) => a + b, 0);
  const maxSeconds = secs.slice(secs.length - n).reduce((a, b) => a + b, 0);
  return { minSeconds, maxSeconds, questions: n };
}

/** The whole-round budget for a drawn set: the sum of each question's limit with extra time applied. */
export function roundBudgetSeconds(queue: Question[], extraTime: number): number {
  return queue.reduce((sum, q) => sum + limitSeconds(q.timeLimitMinutes, extraTime), 0);
}

/** Returns a function that is true on its first call only. Guards against submitting twice. */
export function oncePerSession(): () => boolean {
  let taken = false;
  return () => {
    if (taken) return false;
    taken = true;
    return true;
  };
}

// Written answers are left out of the percentage: they are not auto-graded. Their time still counts.
export function scoreInterview(rows: Scored[]): InterviewReport {
  const graded = rows.filter((r) => !r.written);
  const total = graded.length;
  const solved = graded.filter((r) => r.passedAll).length;
  const score = total === 0 ? 0 : Math.round((solved / total) * 100);
  const usedSeconds = rows.reduce((sum, r) => sum + r.usedSeconds, 0);
  const budgetSeconds = rows.reduce((sum, r) => sum + r.limitSeconds, 0);
  return { rows, solved, total, score, usedSeconds, budgetSeconds };
}

// The starter text shown in the editor for a question. Shared by the problem page and the interview.
export function starterCode(q: Question): string {
  return starterFor(q);
}

// A question counts as unanswered when its editor is empty or still holds the untouched starter text.
export function isUnanswered(q: Question, code: string): boolean {
  return code.trim() === '' || code === starterCode(q);
}

// Whether a question has an answer worth showing as done in the question list: quiz answers that are complete,
// written answers with text, and code that is not the untouched starter. Nothing is graded here.
export function hasAnswer(q: Question, value: QuizAnswer | undefined): boolean {
  const quiz = quizTypeOf(q);
  if (quiz) return value !== undefined && isAnswered(quiz, value);
  if (isWritten(q)) return typeof value === 'string' && value.trim() !== '';
  return typeof value === 'string' && !isUnanswered(q, value);
}

import type { Question, QuizAnswer } from './types';

export const QUIZ_TYPES = ['MCQ', 'MULTI_SELECT', 'TRUE_FALSE', 'FILL_BLANK', 'OUTPUT_PREDICTION'] as const;
export type QuizType = (typeof QUIZ_TYPES)[number];

/** The quiz type of a question, or null when it is code or a written answer. */
export function quizTypeOf(q: Pick<Question, 'answerMode' | 'type'>): QuizType | null {
  if (q.answerMode !== 'QUIZ') return null;
  return (QUIZ_TYPES as readonly string[]).includes(q.type) ? (q.type as QuizType) : null;
}

export function isWritten(q: Pick<Question, 'answerMode'>): boolean {
  return q.answerMode === 'WRITTEN';
}

/** Code questions are the only ones with an editor and a starter. */
export function isCode(q: Pick<Question, 'answerMode'>): boolean {
  return q.answerMode === 'CODE';
}

const TYPE_LABEL: Record<QuizType, string> = {
  MCQ: 'Multiple choice',
  MULTI_SELECT: 'Multi-select',
  TRUE_FALSE: 'True or false',
  FILL_BLANK: 'Fill in the blank',
  OUTPUT_PREDICTION: 'Output prediction',
};

/** Label for the question format, shown on cards and in filters. */
export function formatLabel(q: Pick<Question, 'answerMode' | 'type'>): string {
  const quiz = quizTypeOf(q);
  if (quiz) return TYPE_LABEL[quiz];
  if (isWritten(q)) return 'Written answer';
  // Other code items keep their own type name, as the cards always showed them.
  return q.type === 'CODING' ? 'Coding' : q.type.toLowerCase();
}

/**
 * The order to show options in: each entry is an option's index as the server knows it, which is what gets
 * submitted. Shuffled, so a learner cannot learn an answer by its place, unless the question's text depends on
 * the original order.
 */
export function displayOrder(count: number, fixed: boolean, random: () => number = Math.random): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  if (fixed) return order;
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The answer a learner has not chosen yet. */
export function emptyAnswer(type: QuizType): QuizAnswer | null {
  switch (type) {
    case 'MULTI_SELECT':
      return [];
    case 'FILL_BLANK':
      return '';
    default:
      return null;
  }
}

/**
 * Whether a learner has given an answer. A blank text answer and an empty selection count as not answered,
 * so the server never has to reject them in the interview.
 */
export function isAnswered(type: QuizType, value: QuizAnswer | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  switch (type) {
    case 'MCQ':
    case 'OUTPUT_PREDICTION':
      return typeof value === 'number';
    case 'MULTI_SELECT':
      return Array.isArray(value) && value.length > 0;
    case 'TRUE_FALSE':
      return typeof value === 'boolean';
    case 'FILL_BLANK':
      return typeof value === 'string' && value.trim() !== '';
  }
}

/** Toggles one option for a multi-select answer, keeping indexes unique and sorted. */
export function toggleChoice(chosen: number[], index: number): number[] {
  const next = chosen.includes(index) ? chosen.filter((i) => i !== index) : [...chosen, index];
  return next.sort((a, b) => a - b);
}

export const VERDICT_LABEL: Record<'MET' | 'PARTLY_MET' | 'NOT_MET', string> = {
  MET: 'Met the model answer',
  PARTLY_MET: 'Partly met',
  NOT_MET: 'Did not meet it',
};

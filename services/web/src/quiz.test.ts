import { describe, expect, it } from 'vitest';
import { filterQuestions, EMPTY_FILTERS } from './filter';
import { scoreInterview, type Scored } from './interview';
import { emptyAnswer, formatLabel, isAnswered, quizTypeOf, toggleChoice, displayOrder } from './quiz';
import type { Question } from './types';

function q(partial: Partial<Question> & Pick<Question, 'id'>): Question {
  return {
    title: partial.id,
    technology: 'JAVA',
    versions: ['21'],
    type: 'CODING',
    difficulty: 'EASY',
    skills: [],
    objectives: [],
    statement: '',
    signature: null,
    constraints: [],
    examples: [],
    referenceLinks: [],
    status: 'PUBLISHED',
    answerMode: 'CODE',
    timeLimitMinutes: 10,
    ...partial,
  };
}

describe('quiz formats', () => {
  it('reads the quiz type only from quiz items', () => {
    expect(quizTypeOf(q({ id: 'a', answerMode: 'QUIZ', type: 'MCQ' }))).toBe('MCQ');
    expect(quizTypeOf(q({ id: 'b', answerMode: 'QUIZ', type: 'SCENARIO' }))).toBeNull();
    expect(quizTypeOf(q({ id: 'c', answerMode: 'CODE', type: 'MCQ' }))).toBeNull();
  });

  it('labels every format and keeps the old type names for code items', () => {
    expect(formatLabel(q({ id: 'a', answerMode: 'QUIZ', type: 'OUTPUT_PREDICTION' }))).toBe('Output prediction');
    expect(formatLabel(q({ id: 'b', answerMode: 'QUIZ', type: 'TRUE_FALSE' }))).toBe('True or false');
    expect(formatLabel(q({ id: 'c', answerMode: 'WRITTEN', type: 'SCENARIO' }))).toBe('Written answer');
    expect(formatLabel(q({ id: 'd', answerMode: 'CODE', type: 'CODING' }))).toBe('Coding');
    expect(formatLabel(q({ id: 'e', answerMode: 'CODE', type: 'SPRING_CHALLENGE' }))).toBe('spring_challenge');
  });
});

describe('answers the learner has given', () => {
  it('needs a choice for MCQ and output prediction', () => {
    expect(isAnswered('MCQ', null)).toBe(false);
    expect(isAnswered('MCQ', 0)).toBe(true);
    expect(isAnswered('OUTPUT_PREDICTION', 3)).toBe(true);
  });

  it('needs at least one option for multi-select', () => {
    expect(isAnswered('MULTI_SELECT', [])).toBe(false);
    expect(isAnswered('MULTI_SELECT', [2])).toBe(true);
  });

  it('accepts false as a true or false answer', () => {
    expect(isAnswered('TRUE_FALSE', false)).toBe(true);
    expect(isAnswered('TRUE_FALSE', null)).toBe(false);
  });

  it('treats blank text as not answered', () => {
    expect(isAnswered('FILL_BLANK', '   ')).toBe(false);
    expect(isAnswered('FILL_BLANK', ' singleton ')).toBe(true);
  });

  it('starts each format from its own empty answer', () => {
    expect(emptyAnswer('MULTI_SELECT')).toEqual([]);
    expect(emptyAnswer('FILL_BLANK')).toBe('');
    expect(emptyAnswer('MCQ')).toBeNull();
  });
});

describe('multi-select toggling', () => {
  it('adds, removes and keeps indexes sorted and unique', () => {
    expect(toggleChoice([], 2)).toEqual([2]);
    expect(toggleChoice([2], 0)).toEqual([0, 2]);
    expect(toggleChoice([0, 2], 2)).toEqual([0]);
  });
});

describe('format filter', () => {
  const items = [
    q({ id: 'code', answerMode: 'CODE', type: 'CODING' }),
    q({ id: 'mcq', answerMode: 'QUIZ', type: 'MCQ' }),
    q({ id: 'tf', answerMode: 'QUIZ', type: 'TRUE_FALSE' }),
    q({ id: 'written', answerMode: 'WRITTEN', type: 'SCENARIO' }),
  ];
  const ids = (format: string) => filterQuestions(items, { ...EMPTY_FILTERS, format }).map((x) => x.id);

  it('shows everything for no format', () => {
    expect(ids('')).toEqual(['code', 'mcq', 'tf', 'written']);
  });

  it('filters by answer mode and by quiz type', () => {
    expect(ids('CODE')).toEqual(['code']);
    expect(ids('QUIZ')).toEqual(['mcq', 'tf']);
    expect(ids('TRUE_FALSE')).toEqual(['tf']);
    expect(ids('WRITTEN')).toEqual(['written']);
  });
});

describe('interview score with written answers', () => {
  function row(id: string, partial: Partial<Scored>): Scored {
    return {
      question: q({ id }),
      answered: true,
      passed: 0,
      failed: 0,
      passedAll: false,
      usedSeconds: 30,
      limitSeconds: 120,
      ...partial,
    };
  }

  it('leaves written answers out of the percentage but keeps their time', () => {
    const report = scoreInterview([
      row('quiz-1', { passedAll: true }),
      row('quiz-2', { passedAll: false }),
      row('written', { written: true, passedAll: false, modelAnswer: 'model' }),
    ]);

    expect(report.total).toBe(2);
    expect(report.solved).toBe(1);
    expect(report.score).toBe(50);
    expect(report.usedSeconds).toBe(90);
  });
});

describe('displayOrder', () => {
  it('keeps every option exactly once', () => {
    expect([...displayOrder(5, false)].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it('moves options when not fixed', () => {
    expect(displayOrder(4, false, () => 0)).toEqual([1, 2, 3, 0]);
  });

  it('keeps file order when the question depends on position', () => {
    expect(displayOrder(4, true, () => 0)).toEqual([0, 1, 2, 3]);
  });
});

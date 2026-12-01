import { describe, expect, it } from 'vitest';
import {
  eligibleQuestions,
  isUnanswered,
  oncePerSession,
  starterCode,
  pickInterviewSet,
  roundBudgetSeconds,
  scoreInterview,
  totalTimeRange,
  type InterviewConfig,
  type Scored,
} from './interview';
import type { Question } from './types';

function q(id: string, minutes: number, partial: Partial<Question> = {}): Question {
  return {
    id,
    title: id,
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
    timeLimitMinutes: minutes,
    ...partial,
  };
}

const config: InterviewConfig = {
  technology: 'JAVA',
  difficulty: '',
  count: 2,
  timing: 'perQuestion',
  extraTime: 1,
};

const pool: Question[] = [
  q('a', 10),
  q('b', 20, { difficulty: 'MEDIUM' }),
  q('c', 35, { difficulty: 'HARD' }),
  q('s', 45, { technology: 'SPRING_BOOT', difficulty: 'HARD' }),
];

describe('pickInterviewSet', () => {
  it('draws only from the chosen technology and level', () => {
    const drawn = pickInterviewSet(pool, { ...config, count: 9, difficulty: 'HARD' });
    expect(drawn.map((x) => x.id)).toEqual(['c']);
  });

  it('draws the requested count without repeats', () => {
    const drawn = pickInterviewSet(pool, { ...config, count: 3 }, () => 0.5);
    expect(new Set(drawn.map((x) => x.id)).size).toBe(drawn.length);
    expect(drawn).toHaveLength(3);
  });

  it('uses the same eligibility rule as eligibleQuestions', () => {
    expect(eligibleQuestions(pool, config).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('totalTimeRange', () => {
  it('gives the smallest and largest totals the chosen count could produce', () => {
    // Java questions are 10, 20 and 35 minutes. Two of them total 30 to 55 minutes.
    expect(totalTimeRange(pool, config)).toEqual({ minSeconds: 1800, maxSeconds: 3300, questions: 2 });
  });

  it('applies extra time to every value', () => {
    expect(totalTimeRange(pool, { ...config, extraTime: 1.5 })).toEqual({ minSeconds: 2700, maxSeconds: 4950, questions: 2 });
  });

  it('collapses to one value when only one question matches', () => {
    expect(totalTimeRange(pool, { ...config, count: 9, difficulty: 'MEDIUM' })).toEqual({ minSeconds: 1200, maxSeconds: 1200, questions: 1 });
  });

  it('is zero when nothing matches', () => {
    expect(totalTimeRange(pool, { ...config, technology: 'AWS' })).toEqual({ minSeconds: 0, maxSeconds: 0, questions: 0 });
  });
});

describe('roundBudgetSeconds', () => {
  it('is the sum of the drawn limits with extra time applied', () => {
    expect(roundBudgetSeconds([q('a', 10), q('b', 20)], 1)).toBe(1800);
    expect(roundBudgetSeconds([q('a', 10), q('b', 20)], 1.25)).toBe(2250);
  });
});

describe('oncePerSession', () => {
  it('is true for the first claim only', () => {
    const claim = oncePerSession();
    expect(claim()).toBe(true);
    expect(claim()).toBe(false);
    expect(claim()).toBe(false);
  });

  it('starts fresh for a new session', () => {
    expect(oncePerSession()()).toBe(true);
  });
});

describe('scoreInterview time totals', () => {
  function row(id: string, used: number, limit: number, passedAll: boolean): Scored {
    return { question: q(id, limit / 60), answered: true, passed: 0, failed: 0, passedAll, usedSeconds: used, limitSeconds: limit };
  }

  it('sums time used against the budget overall', () => {
    const report = scoreInterview([row('a', 360, 600, true), row('b', 600, 1200, false)]);
    expect(report.usedSeconds).toBe(960);
    expect(report.budgetSeconds).toBe(1800);
    expect(report.score).toBe(50);
  });

  it('keeps per-question time on each row', () => {
    const report = scoreInterview([row('a', 360, 600, true)]);
    expect(report.rows[0].usedSeconds).toBe(360);
    expect(report.rows[0].limitSeconds).toBe(600);
  });
});

describe('starterCode for Spring items', () => {
  it('is a full Java file, and counts as unanswered until edited', () => {
    const spring = q('spring', 45, { technology: 'SPRING_BOOT', signature: null, constraints: ['Use com.codemaster.catalog.'] });
    const starter = starterCode(spring);

    expect(starter.startsWith('package com.codemaster.catalog;')).toBe(true);
    expect(starter).not.toContain('null');
    expect(isUnanswered(spring, starter)).toBe(true);
  });
});

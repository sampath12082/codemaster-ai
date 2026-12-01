import { describe, expect, it } from 'vitest';
import { hasAnswer, starterCode } from './interview';
import type { Question } from './types';

function item(partial: Partial<Question>): Question {
  return {
    id: 'q',
    technology: 'JAVA',
    versions: [],
    type: 'CODING',
    difficulty: 'EASY',
    title: 'Q',
    skills: [],
    objectives: [],
    statement: '',
    signature: 'public int sum(int n)',
    constraints: [],
    examples: [],
    referenceLinks: [],
    status: 'PUBLISHED',
    answerMode: 'CODE',
    timeLimitMinutes: 10,
    ...partial,
  };
}

const code = item({});
const quiz = item({ answerMode: 'QUIZ', type: 'MCQ', signature: null });
const written = item({ answerMode: 'WRITTEN', type: 'WRITTEN', signature: null });

describe('hasAnswer', () => {
  it('counts code as answered only once it has changed from the starter', () => {
    expect(hasAnswer(code, undefined)).toBe(false);
    expect(hasAnswer(code, starterCode(code))).toBe(false);
    expect(hasAnswer(code, '')).toBe(false);
    expect(hasAnswer(code, 'public int sum(int n) {\n    return n;\n}')).toBe(true);
  });

  it('counts a quiz answer once one is chosen', () => {
    expect(hasAnswer(quiz, undefined)).toBe(false);
    expect(hasAnswer(quiz, 0)).toBe(true);
  });

  it('counts a written answer once it has text', () => {
    expect(hasAnswer(written, '   ')).toBe(false);
    expect(hasAnswer(written, 'Two pointers.')).toBe(true);
  });
});

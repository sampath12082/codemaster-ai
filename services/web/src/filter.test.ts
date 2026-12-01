import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, filterQuestions, skillsOf } from './filter';
import type { Question } from './types';

function q(partial: Partial<Question> & Pick<Question, 'id' | 'title'>): Question {
  return {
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

const items: Question[] = [
  q({ id: 'java-001', title: 'Sum of Digits', skills: ['loops', 'arithmetic'] }),
  q({ id: 'java-002', title: 'Palindrome', skills: ['strings'], difficulty: 'MEDIUM' }),
  q({ id: 'spring-001', title: 'Question by Id', technology: 'SPRING_BOOT', skills: ['rest'], difficulty: 'HARD' }),
];

describe('filterQuestions', () => {
  it('returns everything when no filter is set', () => {
    expect(filterQuestions(items, EMPTY_FILTERS)).toHaveLength(3);
  });

  it('filters by technology', () => {
    const r = filterQuestions(items, { ...EMPTY_FILTERS, technology: 'SPRING_BOOT' });
    expect(r.map((x) => x.id)).toEqual(['spring-001']);
  });

  it('filters by difficulty', () => {
    const r = filterQuestions(items, { ...EMPTY_FILTERS, difficulty: 'MEDIUM' });
    expect(r.map((x) => x.id)).toEqual(['java-002']);
  });

  it('filters by skill', () => {
    const r = filterQuestions(items, { ...EMPTY_FILTERS, skill: 'strings' });
    expect(r.map((x) => x.id)).toEqual(['java-002']);
  });

  it('searches title, id and skills case-insensitively', () => {
    expect(filterQuestions(items, { ...EMPTY_FILTERS, search: 'PALIN' }).map((x) => x.id)).toEqual(['java-002']);
    expect(filterQuestions(items, { ...EMPTY_FILTERS, search: 'spring-001' }).map((x) => x.id)).toEqual(['spring-001']);
    expect(filterQuestions(items, { ...EMPTY_FILTERS, search: 'arith' }).map((x) => x.id)).toEqual(['java-001']);
  });

  it('combines filters with AND', () => {
    const r = filterQuestions(items, { technology: 'JAVA', difficulty: 'EASY', skill: 'loops', search: '', status: '', format: '' });
    expect(r.map((x) => x.id)).toEqual(['java-001']);
  });

  it('ignores whitespace-only search text', () => {
    expect(filterQuestions(items, { ...EMPTY_FILTERS, search: '   ' })).toHaveLength(3);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterQuestions(items, { ...EMPTY_FILTERS, search: 'no-such-thing' })).toEqual([]);
  });
});

describe('skillsOf', () => {
  it('returns distinct sorted skills across questions', () => {
    expect(skillsOf(items)).toEqual(['arithmetic', 'loops', 'rest', 'strings']);
  });
});

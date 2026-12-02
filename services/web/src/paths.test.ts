import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadOnboarding, PATHS, pathById, recommendFor, saveOnboarding, shouldOnboard } from './paths';
import type { QuestionSummary } from './types';

const q = (id: string, technology: string, difficulty: string): QuestionSummary => ({
  id, technology, type: 'MCQ', difficulty, title: id, skills: [], answerMode: 'QUIZ', timeLimitMinutes: 5,
});
const tried = { solved: false, attempts: 1, lastPassed: false, firstSolvedAt: null, lastAttemptAt: '2026-01-01T00:00:00Z' };

describe('choose your path', () => {
  it('offers the five paths', () => {
    expect(PATHS.map((p) => p.label)).toEqual(['Java', 'Spring Boot', 'AWS', 'Distributed systems', 'Interview prep']);
    expect(pathById('aws')?.technology).toBe('AWS');
    expect(pathById('interview-prep')?.technology).toBeNull();
    expect(pathById('nope')).toBeNull();
  });

  it('opens only for a learner with no progress and no earlier choice', () => {
    expect(shouldOnboard(null, {})).toBe(true);
    expect(shouldOnboard(null, { a: tried })).toBe(false);
    expect(shouldOnboard({ email: 'a@b.c', path: null }, {})).toBe(false);
    expect(shouldOnboard({ email: 'a@b.c', path: 'java' }, {})).toBe(false);
  });

  it('recommends the easiest untried question of the technology, and nothing for interview prep', () => {
    const list = [q('java-1', 'JAVA', 'HARD'), q('aws-1', 'AWS', 'EASY'), q('java-2', 'JAVA', 'EASY'), q('java-3', 'JAVA', 'EASY')];
    expect(recommendFor(pathById('java')!, list, {})?.id).toBe('java-2');
    expect(recommendFor(pathById('java')!, list, { 'java-2': tried })?.id).toBe('java-3');
    expect(recommendFor(pathById('spring-boot')!, list, {})).toBeNull();
    expect(recommendFor(pathById('interview-prep')!, list, {})).toBeNull();
  });
});

describe('the saved choice', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
    });
  });

  it('is kept per learner', () => {
    expect(loadOnboarding('a@b.c')).toBeNull();
    saveOnboarding({ email: 'a@b.c', path: 'aws' });
    expect(loadOnboarding('a@b.c')).toEqual({ email: 'a@b.c', path: 'aws' });
    expect(loadOnboarding('other@b.c')).toBeNull();
  });

  it('remembers a skip, and ignores an unknown path', () => {
    saveOnboarding({ email: 'a@b.c', path: null });
    expect(loadOnboarding('a@b.c')).toEqual({ email: 'a@b.c', path: null });
    saveOnboarding({ email: 'a@b.c', path: 'gone' });
    expect(loadOnboarding('a@b.c')).toEqual({ email: 'a@b.c', path: null });
  });

  it('works when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    });
    expect(loadOnboarding('a@b.c')).toBeNull();
    expect(() => saveOnboarding({ email: 'a@b.c', path: null })).not.toThrow();
  });
});
